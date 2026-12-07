import { and, desc, eq } from "drizzle-orm";
import { commercialLabelForFamily, getInstitution, institutions, type FinanceProduct, type OfficialFieldMapping, type ProductCategory, type SnapshotMeta, type Vertical } from "@shared/openFinance";
import { getDb } from "./db";
import { validateOpenDataLoansPage } from "./openFinanceLoansOas";
import { endpointInventory, marketSnapshots, openDataPayloads, openFinanceEndpointAttempts, openFinanceEndpointCatalog, openFinanceParticipants } from "../drizzle/schema";

const DIRECTORY_URL = "https://data.directory.openbankingbrasil.org.br/participants";
const BANK_TIMEOUT_MS = 8_000;
const COOLDOWN_MS = 30 * 60 * 1_000;
const cache: Partial<Record<Vertical, FinanceProduct[]>> = {};
const metadata: Partial<Record<Vertical, SnapshotMeta>> = {};
const inFlight: Partial<Record<Vertical, Promise<RefreshResult>>> = {};

type Phase = "fase1" | "fase4a";
type DirectoryEndpoint = {
  institutionCode: string;
  organisationName: string;
  registrationNumber: string | null;
  organisationId: string | null;
  phase: Phase;
  family: string;
  version: string | null;
  status: string | null;
  endpoint: string;
  totalRecords?: number | null;
  totalPages?: number | null;
  pagesFetched?: number;
  recordsCollected?: number;
  partial?: boolean;
  coverageReason?: string;
};
type DirectoryParticipant = {
  organisationId: string;
  organisationName: string;
  registrationNumber: string | null;
  status: string;
  families: string[];
  authorisationServers: unknown[];
};
type DirectoryCatalogEndpoint = {
  organisationId: string;
  institutionCode: string;
  organisationName: string;
  registrationNumber: string | null;
  phase: Phase | null;
  family: string;
  category: string;
  modality: string | null;
  version: string | null;
  endpoint: string;
  directoryStatus: string | null;
  selectionStatus: "eligible" | "mapped" | "not_supported" | "inactive";
  selectionReason: string;
};
type DirectoryCollection = { participantsCount: number; participants: DirectoryParticipant[]; catalogEndpoints: DirectoryCatalogEndpoint[]; endpoints: DirectoryEndpoint[] };
type RefreshResult = { products: FinanceProduct[]; meta: SnapshotMeta; cooldown?: boolean; message?: string };
type RefreshOptions = { rediscover?: boolean };
const SUPPORTED_ENDPOINT_PATH = /\/opendata-(?:accounts|creditcards|credit-cards|loans|financings|unarranged|investments)\//i;

function defaultMeta(vertical: Vertical): SnapshotMeta {
  return {
    source: "unavailable",
    sourceLabel: "Nenhuma coleta pública confirmada",
    fetchedAt: "1970-01-01T00:00:00.000Z",
    participantsCount: null,
    endpointsDiscovered: 0,
    endpointsSucceeded: 0,
    endpointsFailed: 0,
    coverageMatrix: buildCoverageMatrix([], vertical),
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function parseParticipants(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  const record = asRecord(raw);
  if (!record) return [];
  for (const key of ["participants", "data", "items", "results"]) {
    if (Array.isArray(record[key])) return record[key] as unknown[];
  }
  return [];
}

function textValue(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function resolveInstitutionCode(name: string): string | null {
  const normalized = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const aliases: Record<string, string[]> = {
    sofisa: ["sofisa"], itau: ["itau", "itaú"], nubank: ["nubank"], bradesco: ["bradesco"],
    inter: ["banco inter", "intermedium"], btg: ["btg pactual", "btg"], bb: ["banco do brasil", "bb tecnologia"],
    santander: ["santander"], c6: ["c6 bank", "c6 s.a."], xp: ["xp investimentos", "xp s.a", "xp"], caixa: ["caixa economica", "caixa"],
  };
  for (const [code, terms] of Object.entries(aliases)) {
    if (terms.some(term => {
      const alias = term.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
      return new RegExp(`(^|\\s|[-.])${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=$|\\s|[-.])`).test(normalized);
    })) return code;
  }
  return null;
}

function extractDirectoryEndpoints(participant: unknown): DirectoryEndpoint[] {
  const record = asRecord(participant);
  if (!record) return [];
  const organisationName = textValue(record.OrganisationName ?? record.organisationName ?? record.name) ?? "Instituição não identificada";
  const institutionCode = resolveInstitutionCode(organisationName);
  if (!institutionCode) return [];
  const servers = Array.isArray(record.AuthorisationServers) ? record.AuthorisationServers : [];
  const result: DirectoryEndpoint[] = [];
  for (const server of servers) {
    const serverRecord = asRecord(server);
    const resources = serverRecord && Array.isArray(serverRecord.ApiResources) ? serverRecord.ApiResources : [];
    for (const resource of resources) {
      const resourceRecord = asRecord(resource);
      if (!resourceRecord) continue;
      const apiFamily = textValue(resourceRecord.ApiFamilyType ?? resourceRecord.apiFamilyType);
      if (!apiFamily) continue;
      const endpoints = Array.isArray(resourceRecord.ApiDiscoveryEndpoints) ? resourceRecord.ApiDiscoveryEndpoints : [];
      for (const discovery of endpoints) {
        const discoveryRecord = asRecord(discovery);
        const endpoint = textValue(discoveryRecord?.ApiEndpoint ?? discoveryRecord?.apiEndpoint ?? discoveryRecord?.url);
        const familyMatch = endpoint?.match(/\/(opendata-(?:accounts|creditcards|credit-cards|loans|financings|unarranged|investments))\/v[^/]+\/([^/?]+)/i);
        const supportedOpenData = Boolean(familyMatch || /^(?:opendata-)?(?:accounts|creditcards|credit-cards|loans|financings|unarranged|investments)(?:_|$)/i.test(apiFamily));
        const isOpenData = supportedOpenData;
        const family = familyMatch ? `${familyMatch[1]}_${familyMatch[2]}`.toLowerCase() : apiFamily.startsWith("opendata-") ? apiFamily : `opendata-${apiFamily}`;
        const phase: Phase | null = !isOpenData ? null : family.startsWith("opendata-investments_") || endpoint?.includes("/opendata-investments/") ? "fase4a" : "fase1";
        const status = textValue(resourceRecord.Status ?? resourceRecord.status);
        if (!endpoint || !phase || endpoint.includes("{") || status?.toLowerCase() === "inactive") continue;
        result.push({
          institutionCode,
          organisationName,
          registrationNumber: textValue(record.RegistrationNumber ?? record.registrationNumber),
          organisationId: textValue(record.OrganisationId ?? record.organisationId),
          phase,
          family,
          version: textValue(resourceRecord.ApiVersion ?? resourceRecord.apiVersion),
          status,
          endpoint,
        });
      }
    }
  }
  return result;
}

function extractDirectoryParticipant(participant: unknown): DirectoryParticipant | null {
  const record = asRecord(participant);
  if (!record) return null;
  const organisationName = textValue(record.OrganisationName ?? record.organisationName ?? record.name);
  if (!organisationName) return null;
  const organisationId = textValue(record.OrganisationId ?? record.organisationId) ?? `name-${stableHash(organisationName)}`;
  const status = textValue(record.Status ?? record.status) ?? "Unknown";
  const registrationNumber = textValue(record.RegistrationNumber ?? record.registrationNumber);
  const servers = Array.isArray(record.AuthorisationServers) ? record.AuthorisationServers : [];
  const families = [...new Set(servers.flatMap(server => {
    const serverRecord = asRecord(server);
    const resources = serverRecord && Array.isArray(serverRecord.ApiResources) ? serverRecord.ApiResources : [];
    return resources.flatMap(resource => {
      const resourceRecord = asRecord(resource);
      const family = textValue(resourceRecord?.ApiFamilyType ?? resourceRecord?.apiFamilyType);
      return family ? [family] : [];
    });
  }))].sort();
  return { organisationId, organisationName, registrationNumber, status, families, authorisationServers: servers };
}

function isCreditCardFamily(family: string) { return /credit-?cards/i.test(family); }

function categoryLabelForFamily(family: string) {
  if (family.includes("accounts")) return "Conta";
  if (isCreditCardFamily(family)) return "Cartões";
  if (family.includes("loans")) return "Empréstimos";
  if (family.includes("financings")) return "Financiamentos";
  if (family.includes("unarranged")) return "Cheque especial";
  if (family.includes("bank-fixed-incomes")) return "Renda fixa bancária";
  if (family.includes("credit-fixed-incomes")) return "Renda fixa de crédito";
  if (family.includes("funds")) return "Fundos";
  if (family.includes("treasure-titles")) return "Tesouro";
  if (family.includes("variable-incomes")) return "Renda variável";
  if (family.includes("pension")) return "Previdência";
  if (family.includes("insurance")) return "Seguros";
  if (family.includes("exchange")) return "Câmbio";
  if (family.includes("acquiring")) return "Adquirência";
  if (family.includes("invoicefinancing")) return "Antecipação de recebíveis";
  if (family.includes("capitalization")) return "Capitalização";
  return "Outros dados abertos";
}

function modalityForFamily(family: string) {
  if (family.includes("personal")) return "Pessoa física";
  if (family.includes("business")) return "Pessoa jurídica";
  if (family.includes("investments")) return "Investimentos";
  return null;
}

function segmentForFamily(family: string): import("@shared/openFinance").Segment {
  const normalized = family.toLowerCase();
  if (normalized.includes("personal")) return "PF";
  if (normalized.includes("business")) return "PJ";
  if (normalized.includes("investments")) return "nao_aplicavel";
  return "nao_informado";
}

function investmentTypeForFamily(family: string, rawType?: unknown): import("@shared/openFinance").InvestmentType {
  const value = textValue(rawType)?.toUpperCase() ?? "";
  if (value === "CDB") return "CDB";
  if (value === "LCI") return "LCI";
  if (value === "LCA") return "LCA";
  if (value === "LC") return "LC";
  if (family.includes("treasure-titles")) return "tesouro";
  if (family.includes("funds")) return "fundo";
  if (family.includes("variable-incomes")) return "renda_variavel";
  return "outro";
}

function extractDirectoryCatalogEndpoints(participant: unknown): DirectoryCatalogEndpoint[] {
  const record = asRecord(participant);
  if (!record) return [];
  const organisationName = textValue(record.OrganisationName ?? record.organisationName ?? record.name);
  if (!organisationName) return [];
  const organisationId = textValue(record.OrganisationId ?? record.organisationId) ?? `name-${stableHash(organisationName)}`;
  const institutionCode = resolveInstitutionCode(organisationName) ?? `org-${stableHash(organisationId)}`;
  const registrationNumber = textValue(record.RegistrationNumber ?? record.registrationNumber);
  const servers = Array.isArray(record.AuthorisationServers) ? record.AuthorisationServers : [];
  const output: DirectoryCatalogEndpoint[] = [];
  for (const server of servers) {
    const serverRecord = asRecord(server);
    const resources = serverRecord && Array.isArray(serverRecord.ApiResources) ? serverRecord.ApiResources : [];
    for (const resource of resources) {
      const resourceRecord = asRecord(resource);
      if (!resourceRecord) continue;
      const family = textValue(resourceRecord.ApiFamilyType ?? resourceRecord.apiFamilyType);
      if (!family) continue;
      const version = textValue(resourceRecord.ApiVersion ?? resourceRecord.apiVersion);
      const directoryStatus = textValue(resourceRecord.Status ?? resourceRecord.status);
      const endpoints = Array.isArray(resourceRecord.ApiDiscoveryEndpoints) ? resourceRecord.ApiDiscoveryEndpoints : [];
      for (const discovery of endpoints) {
        const discoveryRecord = asRecord(discovery);
        const endpoint = textValue(discoveryRecord?.ApiEndpoint ?? discoveryRecord?.apiEndpoint ?? discoveryRecord?.url);
        if (!endpoint) continue;
        const isOpenData = family.toLowerCase().startsWith("opendata-");
        const isInvestment = /^opendata-investments_/i.test(family);
        const isPhaseOne = /^opendata-(?:accounts|creditcards|credit-cards|loans|financings|unarranged)_/i.test(family);
        const phase: Phase | null = isInvestment ? "fase4a" : isPhaseOne ? "fase1" : null;
        const inactive = directoryStatus?.toLowerCase() === "inactive";
        const eligible = isOpenData && Boolean(phase) && !inactive && !endpoint.includes("{");
        const selectionStatus = inactive ? "inactive" : eligible ? "eligible" : isOpenData ? "mapped" : "not_supported";
        const selectionReason = inactive
          ? "Recurso inativo no diretório oficial."
          : eligible
            ? "Família de dados abertos elegível para a fase correspondente."
            : isOpenData
              ? "Família de dados abertos mapeada, mas fora do escopo inicial de Fase 1 e Fase 4A."
              : "Recurso do diretório mantido no catálogo, sem seleção para coleta de dados abertos nesta etapa.";
        output.push({ organisationId, institutionCode, organisationName, registrationNumber, phase, family, category: categoryLabelForFamily(family), modality: modalityForFamily(family), version, endpoint, directoryStatus, selectionStatus, selectionReason });
      }
    }
  }
  return output;
}

async function collectDirectory(): Promise<DirectoryCollection> {
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60_000);
    try {
      const response = await fetch(DIRECTORY_URL, { headers: { Accept: "application/json", "User-Agent": "RadarOpenFinance/1.0" }, signal: controller.signal });
      if (!response.ok) throw new Error(`Diretório retornou HTTP ${response.status}`);
      const raw: unknown = await response.json();
      const participants = parseParticipants(raw);
      const directoryParticipants = participants.flatMap(participant => {
        const extracted = extractDirectoryParticipant(participant);
        return extracted ? [extracted] : [];
      });
      const catalogEndpoints = participants.flatMap(extractDirectoryCatalogEndpoints);
      const endpoints = participants.flatMap(extractDirectoryEndpoints);
      const uniqueCatalog = new Map<string, DirectoryCatalogEndpoint>();
      for (const endpoint of catalogEndpoints) uniqueCatalog.set(`${endpoint.organisationId}|${endpoint.family}|${endpoint.version ?? ""}|${endpoint.endpoint}`, endpoint);
      const unique = new Map<string, DirectoryEndpoint>();
      for (const endpoint of endpoints) unique.set(`${endpoint.institutionCode}|${endpoint.phase}|${endpoint.family}|${endpoint.endpoint}`, endpoint);
      return { participantsCount: participants.length, participants: directoryParticipants, catalogEndpoints: [...uniqueCatalog.values()], endpoints: [...unique.values()] };
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 1_000 * 2 ** (attempt - 1)));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError ?? "Falha ao consultar diretório"));
}

function verticalForPhase(phase: Phase): Vertical {
  return phase === "fase1" ? "conta" : "investimentos";
}

function categoryForFamily(family: string): ProductCategory {
  if (family.includes("accounts")) return "conta";
  if (isCreditCardFamily(family)) return "cartao";
  if (family.includes("loans")) return "emprestimo";
  if (family.includes("financings")) return "financiamento";
  if (family.includes("unarranged")) return "cheque_especial";
  if (family.includes("investments")) return "investimento";
  return "tarifa_avulsa";
}

function scalarEntries(value: unknown, path = "", output: Array<{ path: string; value: unknown }> = [], depth = 0) {
  if (depth > 12 || output.length > 200) return output;
  if (Array.isArray(value)) {
    value.slice(0, 30).forEach((item, index) => scalarEntries(item, `${path}[${index}]`, output, depth + 1));
    return output;
  }
  const record = asRecord(value);
  if (!record) {
    if (value !== null && value !== undefined) output.push({ path, value });
    return output;
  }
  for (const [key, item] of Object.entries(record)) scalarEntries(item, path ? `${path}.${key}` : key, output, depth + 1);
  return output;
}

function firstText(value: unknown, keys: string[]): string | null {
  const entries = scalarEntries(value);
  for (const key of keys) {
    const found = entries.find(entry => entry.path.toLowerCase().split(/[.\[]/).pop()?.replace(/\]$/, "") === key.toLowerCase() && typeof entry.value === "string");
    if (found) return textValue(found.value);
  }
  return entries.find(entry => typeof entry.value === "string" && textValue(entry.value) && String(entry.value).length < 180)?.value as string ?? null;
}

function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

type PricePoint = { value: number; weight: number | null; tier: string | null; trigger: string | null; path: string };
type NormalizedMetric = {
  kind: "fee" | "rate" | "amount";
  metricLabel: string;
  metricKey?: string;
  offerName: string;
  unit: string;
  base: string;
  periodicity: string;
  values: number[];
  average: number | null;
  indexerComponentAvg?: number | null;
  sourcePath: string;
  tierCount: number;
  requiredTierCount?: number;
  tierCoverageComplete?: boolean;
  absenceReason?: FinanceProduct["absenceReason"];
  absenceDetail?: string;
  coverageReason?: string;
  trigger: string | null;
  tier: string | null;
  valueMethod: "weighted" | "median" | "direct" | "not_applicable";
  indexer?: string | null;
  indexerMultiplier?: number | null;
  rangeMin?: number | null;
  rangeMax?: number | null;
  termBucket?: string | null;
  graceBucket?: string | null;
  redemptionTerm?: string | null;
  liquidityBucket?: "diaria" | "com_carencia" | "no_vencimento" | "nao_informada";
  graceText?: string | null;
  termText?: string | null;
  minimumAmount?: number | null;
  maximumAmount?: number | null;
  official?: Omit<OfficialFieldMapping, "schemaVersion">;
};

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function parseNumber(value: unknown) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!/^-?\d+(?:\.\d+)?$/.test(text)) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function asArray(value: unknown): unknown[] { return Array.isArray(value) ? value : []; }
function recordArray(value: unknown, key: string): Record<string, unknown>[] {
  return asArray(asRecord(value)?.[key]).flatMap(item => { const record = asRecord(item); return record ? [record] : []; });
}
function labelForType(value: unknown) {
  const text = textValue(value) ?? "Oferta financeira";
  const labels: Record<string, string> = {
    CONTA_DEPOSITO_A_VISTA: "Conta de depósito à vista",
    EMPRESTIMO_CHEQUE_ESPECIAL: "Empréstimo cheque especial",
    EMPRESTIMO_CONTA_GARANTIDA: "Empréstimo conta garantida",
    EMPRESTIMO_CREDITO_PESSOAL_CONSIGNADO: "Empréstimo pessoal consignado",
    EMPRESTIMO_CREDITO_PESSOAL_SEM_CONSIGNACAO: "Empréstimo pessoal sem consignação",
    EMPRESTIMO_HOME_EQUITY: "Empréstimo home equity",
    EMPRESTIMO_MICROCREDITO_PRODUTIVO_ORIENTADO: "Empréstimo microcrédito produtivo orientado",
  };
  return labels[text] ?? text.replaceAll("_", " ").toLowerCase().replace(/(^|\s)\S/g, char => char.toUpperCase());
}

function officialMapping(family: string, jsonPath: string, meaning: string, wireFormat: string, conversion: string): Omit<OfficialFieldMapping, "schemaVersion"> {
  return { schemaFamily: family.replace(/^opendata-/, ""), jsonPath, meaning, wireFormat, conversion };
}

function officialRateMapping(family: string, jsonPath: string, indexer: string, postFixed = false) {
  const isCreditOpenData = /(?:creditcards|credit-cards|loans|financings|unarranged)/i.test(family);
  if (!isCreditOpenData) return { base: "não confirmada", periodicity: "não informada", official: undefined };
  return {
    base: postFixed ? "taxa efetiva pós-fixada" : "taxa efetiva",
    periodicity: "referência mensal; incidência não especificada",
    official: officialMapping(family, jsonPath, postFixed
      ? `minimumRate/maximumRate são os limites efetivos publicados; applications[].indexer.rate é a mediana da componente prefixada da faixa, enquanto rate é o multiplicador do indexador ${indexer}`
      : `mediana da taxa efetiva cobrada no intervalo da faixa; indexador de composição ${indexer}`, "percentual em fração decimal", "valor × 100 para exibição percentual; multiplicador do indexador preservado separadamente"),
  };
}

function pointArray(value: unknown, valueKey: string, sourcePath: string): PricePoint[] {
  return asArray(value).flatMap((item, index) => {
    const record = asRecord(item); if (!record) return [];
    const raw = parseNumber(record[valueKey]); if (raw === null) return [];
    const customers = parseNumber(asRecord(record.customers)?.rate);
    return [{ value: raw, weight: customers, tier: textValue(record.interval), trigger: textValue(record.chargingTriggerInfo), path: `${sourcePath}[${index}].${valueKey}` }];
  });
}

function calculate(points: PricePoint[], requireCompleteWeights = false) {
  const values = points.map(point => point.value);
  const weights = points.map(point => point.weight ?? 0);
  const weightTotal = weights.reduce((sum, value) => sum + value, 0);
  const completeWeights = points.length > 0 && points.every(point => point.weight !== null);
  const requiredIntervals = new Set(["1_FAIXA", "2_FAIXA", "3_FAIXA", "4_FAIXA"]);
  const observedIntervals = points.map(point => point.tier);
  const completeIntervals = points.length === 4
    && observedIntervals.every(interval => interval !== null && requiredIntervals.has(interval))
    && new Set(observedIntervals).size === 4;
  const validWeights = completeWeights && weights.every(weight => weight >= 0 && weight <= 1)
    && Math.abs(weightTotal - 1) <= 0.00001;
  const weighted = completeIntervals && validWeights
    ? points.reduce((sum, point) => sum + point.value * (point.weight ?? 0), 0) / weightTotal
    : null;
  const average = weighted !== null ? weighted : requireCompleteWeights ? null : median(values);
  return { min: values.length ? Math.min(...values) : null, max: values.length ? Math.max(...values) : null, average, completeIntervals, method: weighted !== null ? "weighted" as const : requireCompleteWeights ? "not_applicable" as const : "median" as const };
}

function metricFromPoints(args: Omit<NormalizedMetric, "values" | "average" | "tierCount" | "valueMethod"> & { points: PricePoint[]; scale?: number; requireCompleteWeights?: boolean }): NormalizedMetric | null {
  const points = args.points; if (!points.length) return null;
  const scale = args.scale ?? 1;
  const calculated = calculate(points.map(point => ({ ...point, value: point.value * scale })), args.requireCompleteWeights);
  return { ...args, tier: points.length === 1 ? args.tier ?? points[0].tier : null, values: points.map(point => point.value * scale), average: calculated.average, tierCount: new Set(points.map(point => point.tier).filter((tier): tier is string => Boolean(tier))).size, tierCoverageComplete: calculated.completeIntervals, valueMethod: calculated.method };
}

function metricKeyFor(label: string, code?: string | null) {
  const source = (code || label).toUpperCase();
  if (source.includes("ANUIDADE")) return "ANUIDADE";
  if (source.includes("SAQUE")) return "SAQUE";
  if (source.includes("TED")) return "TED";
  if (source.includes("DOC")) return "DOC";
  if (source.includes("PIX")) return "PIX";
  if (source.includes("EXTRATO")) return "EXTRATO";
  if (source.includes("PACOTE") || source.includes("MENSALIDADE")) return "PACOTE_MENSALIDADE";
  if (source.includes("JUROS ROTATIVO")) return "JUROS_ROTATIVO";
  if (source.includes("JUROS PARCELADO")) return "JUROS_PARCELADO";
  if (source.includes("REMUNERAÇÃO") || source.includes("REMUNERACAO")) return `REMUNERACAO_${source.includes("CDI") ? "CDI" : source.includes("IPCA") ? "IPCA" : "OUTRA"}`;
  return code ? `OUTRO:${code}` : label.toUpperCase().replace(/[^A-Z0-9]+/g, "_");
}
function serviceLabel(code: string | null, name: string | null) {
  const raw = name ?? code ?? "Serviço";
  const normalized = raw.toUpperCase();
  if (normalized.includes("ANUIDADE")) return "Anuidade";
  if (normalized.includes("SAQUE")) return "Saque";
  if (normalized.includes("TED")) return "TED";
  if (normalized.includes("DOC")) return "DOC";
  if (normalized.includes("PIX")) return "PIX";
  if (normalized.includes("EXTRATO")) return "Extrato";
  if (normalized.includes("CHEQUE_ADMINISTRATIVO")) return "Cheque administrativo";
  return raw.replaceAll("_", " ").toLowerCase().replace(/(^|\s)\S/g, char => char.toUpperCase());
}

function serviceMetrics(item: Record<string, unknown>, offerName: string, family: string, sourcePrefix: string): NormalizedMetric[] {
  const output: NormalizedMetric[] = [];
  const feeRoot = asRecord(item.fees);
  const services = [
    ...recordArray(feeRoot, "services").map((service, index) => ({ service, branch: "services", index })),
    ...recordArray(feeRoot, "priorityServices").map((service, index) => ({ service, branch: "priorityServices", index })),
    ...recordArray(feeRoot, "otherServices").map((service, index) => ({ service, branch: "otherServices", index })),
  ];
  for (const entry of services) {
    const service = entry.service;
    const code = textValue(service.code);
    const metricLabel = serviceLabel(code, textValue(service.name));
    const trigger = textValue(service.chargingTriggerInfo);
    const servicePath = `${sourcePrefix}.fees.${entry.branch}[${entry.index}]`;
    const prices = pointArray(service.prices, "value", `${servicePath}.prices`);
    const sourcePath = `${servicePath}.prices[].value`;
    const schemaKnown = /(?:accounts|creditcards|credit-cards|loans|financings|unarranged)/i.test(family);
    const minimum = asRecord(service.minimum);
    const maximum = asRecord(service.maximum);
    const declaredMin = parseNumber(minimum?.value);
    const declaredMax = parseNumber(maximum?.value);
    const priceCurrencies = recordArray({ prices: service.prices }, "prices").map(price => textValue(price.currency)).filter((value): value is string => Boolean(value));
    const currencies = [...new Set([...priceCurrencies, textValue(minimum?.currency), textValue(maximum?.currency)].filter((value): value is string => Boolean(value)))];
    const currency = schemaKnown && currencies.length === 1 ? currencies[0] : null;
    const unit = currency === "BRL" ? "R$" : currency ?? "—";
    const metric = metricFromPoints({ kind: "fee", metricLabel, metricKey: metricKeyFor(metricLabel, code), offerName, unit, base: currency ?? "não confirmada", periodicity: "não informada", points: prices, requireCompleteWeights: schemaKnown, rangeMin: declaredMin, rangeMax: declaredMax, requiredTierCount: schemaKnown ? 4 : undefined, sourcePath, tier: prices[0]?.tier ?? null, trigger, indexer: null, indexerMultiplier: null, official: schemaKnown ? officialMapping(family, servicePath, "preços por faixa com distribuição de clientes; minimum.value e maximum.value são os limites monetários publicados", "AmountString e Currency conforme OAS", "preservar os limites publicados separadamente; calcular média ponderada apenas com quatro intervalos únicos e customers.rate válido que some 1") : undefined });
    if (metric) output.push(metric);
  }
  return output;
}

function normalizeInvestment(item: Record<string, unknown>, offerName: string, family: string, sourcePrefix: string): NormalizedMetric[] {
  const output: NormalizedMetric[] = [];
  if (family.includes("funds")) {
    const fees = asRecord(item.fees);
    const addFee = (field: string, label: string, raw: unknown, meaning: string) => {
      const value = parseNumber(raw);
      if (value === null) return;
      const percent = value * 100;
      const sourcePath = `${sourcePrefix}.fees.${field}`;
      output.push({ kind: "fee", metricLabel: label, metricKey: field.toUpperCase(), offerName, unit: "%", base: meaning, periodicity: "não informada", values: [percent], average: percent, rangeMin: percent, rangeMax: percent, sourcePath, tierCount: 1, trigger: null, tier: null, valueMethod: "direct", official: officialMapping(family, sourcePath, meaning, "percentual em fração decimal conforme OAS Funds", "preservar como encargo; converter fração para percentual de apresentação; não tratar como retorno") });
    };
    addFee("maxAdminFee", "Taxa máxima de administração", fees?.maxAdminFee, "taxa máxima de administração do fundo");
    addFee("entryFee", "Taxa de entrada", fees?.entryFee, "taxa de entrada do fundo");
    addFee("exitFee", "Taxa de saída", fees?.exitFee, "taxa de saída do fundo");
    addFee("performanceFee.amount", "Taxa de performance", asRecord(fees?.performanceFee)?.amount, "encargo de performance; benchmark e método devem ser lidos do payload original");
    const conditions = asRecord(item.generalConditions);
    const minimum = asRecord(conditions?.minimumAmount);
    const amount = parseNumber(minimum?.value);
    if (amount !== null) {
      const currency = textValue(minimum?.currency);
      const amountPath = `${sourcePrefix}.generalConditions.minimumAmount.value`;
      output.push({ kind: "amount", metricLabel: "Aplicação mínima", offerName, unit: currency === "BRL" ? "R$" : currency ?? "—", base: currency ? currency : "não confirmada", periodicity: "não se aplica", values: [amount], average: null, minimumAmount: amount, maximumAmount: null, sourcePath: amountPath, tierCount: 1, trigger: null, tier: null, valueMethod: "not_applicable", official: officialMapping(family, amountPath, "valor mínimo de aplicação no fundo", "valor monetário acompanhado de currency", "preservar o valor e sua moeda; não converter moedas") });
    }
    return output;
  }
  if (/credit-fixed-incomes|treasure-titles|variable-incomes/.test(family)) {
    for (const [field, label] of [["custodyFee", "Encargo de custódia"], ["loadingRate", "Taxa de carregamento"]] as const) {
      const fee = asRecord(item[field]);
      if (!fee) continue;
      const points = pointArray(fee.prices, "value", `${sourcePrefix}.${field}.prices`);
      if (!points.length) continue;
      const sourcePath = `${sourcePrefix}.${field}.prices[].value`;
      output.push({ kind: "fee", metricLabel: label, metricKey: field.toUpperCase(), offerName, unit: "—", base: "não confirmada", periodicity: "não informada", values: points.map(point => point.value), average: null, rangeMin: parseNumber(fee.minimum), rangeMax: parseNumber(fee.maximum), sourcePath, tierCount: points.length, trigger: null, tier: null, valueMethod: "not_applicable", official: officialMapping(family, sourcePath, `${label}; operationRate é percentual de operação e não peso de clientes`, "decimal textual e operationRate conforme OAS Investments", "preservar value e limites sem presumir moeda, escala, periodicidade ou retorno; não agregar com operationRate") });
    }
    return output;
  }
  const index = asRecord(item.index);
  const indexer = textValue(index?.indexer) ?? "não confirmado";
  const remuneration = asRecord(index?.issueRemunerationRate);
  const prices = pointArray(remuneration?.prices, "value", `${sourcePrefix}.index.issueRemunerationRate.prices`);
  const declaredMin = parseNumber(remuneration?.minimum);
  const declaredMax = parseNumber(remuneration?.maximum);
  const conditions = asRecord(item.investmentConditions);
  const graceText = textValue(conditions?.gracePeriod);
  const termText = textValue(conditions?.expirationPeriod);
  const redemptionTerm = textValue(conditions?.redemptionTerm);
  const liquidityBucket = redemptionTerm?.toUpperCase().includes("VENCIMENTO") ? "no_vencimento" : graceText ? "com_carencia" : termText?.toLowerCase().includes("diari") ? "diaria" : "nao_informada";
  const ratePath = `${sourcePrefix}.index.issueRemunerationRate.prices[].value`;
  const indexerKey = indexer.toUpperCase();
  const base = ["CDI", "DI", "SELIC"].includes(indexerKey)
    ? `% do ${indexerKey}`
    : indexerKey === "PRE_FIXADO"
      ? "cupom prefixado"
      : indexerKey === "OUTROS"
        ? "indexador + cupom (detalhe não informado)"
        : `${indexerKey} + cupom`;
  const rate = metricFromPoints({ kind: "rate", metricLabel: "Remuneração", metricKey: metricKeyFor("Remuneração", indexer), offerName: `${offerName} · ${indexer}`, unit: "—", base: `${base}; escala e periodicidade não confirmadas`, periodicity: "não informada", points: prices, requireCompleteWeights: true, rangeMin: declaredMin, rangeMax: declaredMax, termBucket: termText, graceBucket: graceText, redemptionTerm, liquidityBucket, graceText, termText, minimumAmount: null, maximumAmount: null, sourcePath: ratePath, tier: prices[0]?.tier ?? null, trigger: null, indexer, indexerMultiplier: null, official: officialMapping(family, ratePath, `valor wire da remuneração de renda fixa associado ao indexador ${indexerKey}; escala econômica e periodicidade não confirmadas`, "decimal textual conforme OAS", "preservar o valor sem anualizar nem aplicar ×100; não calcular média com operationRate") });
  if (rate) output.push(rate);
  return output;
}

function normalizeItem(item: Record<string, unknown>, family: string, sourcePrefix: string): NormalizedMetric[] {
  const offerName = isCreditCardFamily(family)
    ? `${textValue(item.name) ?? "Cartão"} · ${textValue(asRecord(asRecord(item.identification)?.creditCard)?.network) ?? "rede não informada"}`
    : family.includes("funds") ? textValue(item.name) ?? "Fundo sem nome publicado"
      : family.includes("investments") ? `${labelForType(item.investmentType)}`
      : labelForType(item.type ?? item.name);
  const metrics: NormalizedMetric[] = [];
  if (family.includes("investments")) return normalizeInvestment(item, offerName, family, sourcePrefix);
  if (family.includes("accounts")) {
    for (const [index, bundle] of recordArray(item, "serviceBundles").entries()) {
      const name = textValue(bundle.name) ?? "Pacote de serviços";
      const prices = recordArray(bundle, "prices");
      const points = pointArray(bundle.prices, "monthlyFee", `${sourcePrefix}.serviceBundles[${index}].prices`);
      const sourcePath = `${sourcePrefix}.serviceBundles[${index}].prices[].monthlyFee`;
      const currencies = [...new Set(prices.map(price => textValue(price.currency)).filter((value): value is string => Boolean(value)))];
      const minimum = asRecord(bundle.minimum); const maximum = asRecord(bundle.maximum);
      const currency = currencies.length === 1 ? currencies[0] : null;
      const metric = metricFromPoints({ kind: "fee", metricLabel: "Mensalidade do pacote", metricKey: "PACOTE_MENSALIDADE", offerName: `${offerName} · ${name}`, unit: currency === "BRL" ? "R$" : currency ?? "—", base: currency ?? "não confirmada", periodicity: "mensal", points, requireCompleteWeights: true, rangeMin: parseNumber(minimum?.value), rangeMax: parseNumber(maximum?.value), requiredTierCount: 4, sourcePath, tier: points[0]?.tier ?? null, trigger: null, indexer: null, indexerMultiplier: null, official: officialMapping(family, `${sourcePrefix}.serviceBundles[${index}]`, "mensalidade de pacote de serviços; minimum/maximum são limites publicados separados", "monthlyFee e currency conforme OAS", "preservar moeda e mensalidade; calcular média ponderada somente com quatro faixas únicas e distribuição completa de clientes") });
      if (metric) metrics.push(metric);
      metrics.push(...serviceMetrics({ fees: { services: recordArray(bundle, "services") } }, `${offerName} · ${name}`, family, `${sourcePrefix}.serviceBundles[${index}]`));
    }
  }
  metrics.push(...serviceMetrics(item, offerName, family, sourcePrefix));
  const interest = asRecord(item.interest);
  const rateGroups = isCreditCardFamily(family) ? [...recordArray(interest, "rates").map(group => ({ ...group, __metricKey: "JUROS_ROTATIVO", __metricLabel: "Juros rotativo" })), ...recordArray(interest, "instalmentRates").map(group => ({ ...group, __metricKey: "JUROS_PARCELADO", __metricLabel: "Juros parcelado" }))] : recordArray(item, "interestRates");
  const isLoanFamily = /loans/i.test(family);
  const isCreditFamily = /(?:creditcards|credit-cards|loans|financings|unarranged)/i.test(family);
  for (const [index, group] of rateGroups.entries()) {
    const groupRecord = group as Record<string, unknown>;
    const groupName = textValue(groupRecord.__metricLabel) ?? `Taxa de juros · ${textValue(groupRecord.referentialRateIndexer) ?? "indexador não confirmado"}`;
    const indexer = textValue(groupRecord.referentialRateIndexer) ?? "PRE_FIXADO";
    const hasDeclaredIndexer = Boolean(textValue(groupRecord.referentialRateIndexer));
    const applications = asArray(groupRecord.applications).flatMap((application, applicationIndex) => {
      const applicationRecord = asRecord(application); const indexerRecord = asRecord(applicationRecord?.indexer); const value = parseNumber(indexerRecord?.rate);
      if (value === null) return [];
      return [{ value, weight: parseNumber(asRecord(applicationRecord?.customers)?.rate), tier: textValue(applicationRecord?.interval), trigger: null, path: `${sourcePrefix}.interestRates[${index}].applications[${applicationIndex}].indexer.rate` }];
    });
    const min = parseNumber(groupRecord.minimumRate); const max = parseNumber(groupRecord.maximumRate);
    const points = applications;
    const sourcePath = `${sourcePrefix}.${isCreditCardFamily(family) ? (groupName === "Juros parcelado" ? "interest.instalmentRates" : "interest.rates") : "interestRates"}[${index}]`;
    for (const [applicationIndex, point] of points.entries()) {
      point.path = `${sourcePath}.applications[${applicationIndex}].indexer.rate`;
    }
    const postFixed = isCreditFamily && indexer !== "PRE_FIXADO" && indexer !== "SEM_INDEXADOR_TAXA";
    const rateMapping = hasDeclaredIndexer
      ? officialRateMapping(family, `${sourcePath}.applications[].indexer.rate`, indexer, postFixed)
      : { base: "não confirmada", periodicity: "não informada", official: undefined };
    const indexerMultiplier = parseNumber(groupRecord.rate);
    const noIndexerHasNoPublishedRate = isLoanFamily && indexer === "SEM_INDEXADOR_TAXA" && min === 0 && max === 0 && points.length > 0 && points.every(point => point.value === 0) && points.every(point => point.weight === null || point.weight === 0);
    if (noIndexerHasNoPublishedRate) {
      metrics.push({ kind: "rate", metricLabel: "Taxa efetiva não informada", metricKey: "TAXA_EFETIVA_NAO_INFORMADA", offerName, unit: "%", base: "não confirmada", periodicity: "não informada", values: [], average: null, sourcePath, tierCount: 0, trigger: null, tier: null, valueMethod: "not_applicable", indexer, indexerMultiplier, absenceReason: "taxa_nao_informada", absenceDetail: "O grupo SEM_INDEXADOR_TAXA retornou limites e medianas iguais a zero, sem participação de clientes; não representa uma taxa efetiva de 0% confirmada.", coverageReason: "OAS Loans: sem distribuição de clientes ou taxa efetiva utilizável neste grupo." });
      continue;
    }
    if (postFixed) {
      const component = calculate(points.map(point => ({ ...point, value: point.value * 100 })), true);
      metrics.push({ kind: "rate", metricLabel: groupName, metricKey: textValue(groupRecord.__metricKey) ?? metricKeyFor(groupName, indexer), offerName, unit: "%", base: rateMapping.base, periodicity: rateMapping.periodicity, values: points.map(point => point.value * 100), average: null, indexerComponentAvg: component.average, sourcePath, tierCount: new Set(points.map(point => point.tier).filter((tier): tier is string => Boolean(tier))).size, requiredTierCount: 4, tierCoverageComplete: component.completeIntervals, trigger: null, tier: points.length === 1 ? points[0].tier : null, valueMethod: "not_applicable", indexer, indexerMultiplier, rangeMin: min === null ? null : min * 100, rangeMax: max === null ? null : max * 100, official: rateMapping.official });
      continue;
    }
    const metric = metricFromPoints({ kind: "rate", metricLabel: groupName, metricKey: textValue(groupRecord.__metricKey) ?? metricKeyFor(groupName, indexer), offerName, unit: "%", base: rateMapping.base, periodicity: rateMapping.periodicity, points, requireCompleteWeights: isCreditFamily, requiredTierCount: 4, scale: 100, rangeMin: min === null ? null : min * 100, rangeMax: max === null ? null : max * 100, sourcePath, tier: points[0]?.tier ?? null, trigger: null, indexer, indexerMultiplier, official: rateMapping.official });
    if (metric) metrics.push(metric);
  }
  return metrics;
}

export function normalizePayload(payload: unknown, endpoint: DirectoryEndpoint, fetchedAt: string): FinanceProduct[] {
  const root = asRecord(payload);
  const data = root && Array.isArray(root.data) ? root.data : [];
  const institution = getInstitution(endpoint.institutionCode, endpoint.organisationName); if (!institution) return [];
  return data.flatMap((rawItem, offerIndex) => {
    const item = asRecord(rawItem); if (!item) return [];
    return normalizeItem(item, endpoint.family.toLowerCase(), `data[${offerIndex}]`).map((metric, metricIndex) => {
      const values = metric.values; const missing = !values.length; const min = metric.kind === "amount" ? null : metric.rangeMin !== undefined ? metric.rangeMin : missing ? null : Math.min(...values); const max = metric.kind === "amount" ? null : metric.rangeMax !== undefined ? metric.rangeMax : missing ? null : Math.max(...values);
      const incompleteTiers = metric.requiredTierCount !== undefined && metric.tierCoverageComplete !== true;
      const missingAverage = metric.kind !== "amount" && metric.average === null && !missing;
      const tierCoverageReason = incompleteTiers ? `OAS exige ${metric.requiredTierCount} faixas distintas (1_FAIXA a ${metric.requiredTierCount}_FAIXA); foram encontrados ${metric.tierCount} intervalos únicos ou houve faixa inválida.` : undefined;
      const category = metric.kind === "fee" && metric.metricLabel !== "Mensalidade do pacote" && !endpoint.family.toLowerCase().includes("accounts") && !endpoint.family.toLowerCase().includes("investments") ? "tarifa_avulsa" : categoryForFamily(endpoint.family);
      const segment = segmentForFamily(endpoint.family);
      const ageDays = Math.max(0, (Date.now() - new Date(fetchedAt).getTime()) / 86_400_000);
      const endpointPartial = Boolean(endpoint.partial);
      const isConfirmed = !missing && !missingAverage && !incompleteTiers && !endpointPartial && ageDays <= 7 && metric.base !== "não confirmada" && metric.periodicity !== "não informada" && segment !== "nao_informado";
      const dataState = missing ? "sem_dado" as const : endpointPartial || incompleteTiers || missingAverage ? "parcial" as const : ageDays > 7 ? "desatualizado" as const : isConfirmed ? "confirmado" as const : "parcial" as const;
      const comparable = dataState === "confirmado" && metric.kind !== "amount" && metric.average !== null && min !== null && max !== null && metric.base !== "não confirmada" && metric.periodicity !== "não informada" && segment !== "nao_informado" && !metric.indexerMultiplier;
      const offerName = metric.offerName;
      return {
        id: `${endpoint.institutionCode}-${endpoint.phase}-${endpoint.family}-${stableHash(`${endpoint.endpoint}-${offerIndex}-${metricIndex}`)}`.replace(/[^a-z0-9-]/gi, "-"),
        institution: institution.name, institutionCode: endpoint.institutionCode, isSofisa: institution.isSofisa, vertical: verticalForPhase(endpoint.phase), category,
        product: `${offerName} · ${metric.metricLabel}`, offerName, offerIndex, metricLabel: metric.metricLabel, metricKey: metric.metricKey ?? metricKeyFor(metric.metricLabel), segment, investmentType: endpoint.family.toLowerCase().includes("investments") ? investmentTypeForFamily(endpoint.family, item.investmentType) : undefined, dataState, comparable, absenceReason: metric.absenceReason ?? (missing ? "nao_coletado" as const : undefined), absenceDetail: metric.absenceDetail ?? (missing ? endpoint.coverageReason ?? "endpoint respondeu sem valor normalizável" : undefined), base: metric.base, indexer: metric.indexer ?? null, indexerMultiplier: metric.indexerMultiplier ?? null, indexerComponentAvg: metric.indexerComponentAvg ?? null,
        rateMin: min, rateAvg: metric.kind === "amount" ? null : metric.average, rateMax: max, amountMin: metric.kind === "amount" ? Math.min(...values) : null, amountMax: metric.kind === "amount" ? Math.max(...values) : null,
        kind: metric.kind, modality: modalityForFamily(endpoint.family),
        tierCount: metric.tierCount, tier: metric.tier, termBucket: metric.termBucket ?? null, graceBucket: metric.graceBucket ?? null, redemptionTerm: metric.redemptionTerm ?? null, liquidityBucket: metric.liquidityBucket, graceText: metric.graceText, termText: metric.termText, minimumAmount: metric.minimumAmount ?? (metric.kind === "amount" ? min : null), maximumAmount: metric.maximumAmount ?? null, technical: { sourcePath: metric.sourcePath, sourceEndpoint: endpoint.endpoint, family: endpoint.family, serviceCode: metric.metricKey, trigger: metric.trigger, official: metric.official ? { ...metric.official, schemaVersion: /loans/i.test(endpoint.family) ? "1.1.0" : endpoint.version } : undefined }, valueMethod: metric.valueMethod, coverage: missing || endpointPartial || incompleteTiers || missingAverage ? "parcial" as const : "completo" as const, coverageReason: metric.coverageReason ?? endpoint.coverageReason ?? tierCoverageReason ?? (missingAverage ? "média não calculada: não há distribuição completa de pesos ou taxa efetiva média publicada" : missing ? "endpoint respondeu sem valor normalizável" : undefined), recordsCollected: endpoint.recordsCollected, totalRecords: endpoint.totalRecords, unit: metric.unit, periodicity: metric.periodicity,
        detail: `${metric.metricLabel} · ${metric.base}`, source: "public-directory" as const, lastUpdated: fetchedAt, isOutlier: false, dataQuality: missing || incompleteTiers || missingAverage ? "missing" : "valid",
      } satisfies FinanceProduct;
    });
  });
}

async function readPersistedSnapshot(vertical: Vertical) {
  const db = await getDb();
  if (!db) return null;
  try {
    const rows = await db.select().from(marketSnapshots).where(and(eq(marketSnapshots.vertical, vertical), eq(marketSnapshots.source, "public-directory"))).orderBy(desc(marketSnapshots.fetchedAt)).limit(1);
    const snapshot = rows[0];
    if (!snapshot) return null;
    const parsed = JSON.parse(snapshot.payload) as FinanceProduct[];
    const trusted = Array.isArray(parsed) ? parsed.filter(product => product.source === "public-directory" && product.dataQuality !== "illustrative") : [];
    if (!trusted.length) return null;
    return { products: trusted, meta: { source: "public-directory", sourceLabel: "Open Finance Brasil · cache normalizado", fetchedAt: snapshot.fetchedAt.toISOString(), participantsCount: snapshot.participantsCount, endpointsDiscovered: snapshot.endpointsDiscovered ?? 0, endpointsSucceeded: snapshot.endpointsSucceeded ?? 0, endpointsFailed: snapshot.endpointsFailed ?? 0, coverageMatrix: buildCoverageMatrix(trusted, vertical), snapshotBytes: Buffer.byteLength(snapshot.payload, "utf8") } satisfies SnapshotMeta };
  } catch (error) {
    console.warn("[OpenFinance] Falha ao ler snapshot persistido:", error);
    return null;
  }
}

async function readPersistedActualProducts(vertical: Vertical): Promise<Record<string, FinanceProduct[]>> {
  const db = await getDb();
  if (!db) return {};
  const byBank: Record<string, FinanceProduct[]> = {};
  try {
    const phase: Phase = vertical === "conta" ? "fase1" : "fase4a";
    const rows = await db.select().from(openDataPayloads).where(eq(openDataPayloads.phase, phase));
    for (const row of rows) {
      if (!row.payload || !SUPPORTED_ENDPOINT_PATH.test(row.endpoint)) continue;
      try {
        const payload = JSON.parse(row.payload) as unknown;
        const coverage = asRecord(asRecord(payload)?.coverage);
        const endpoint: DirectoryEndpoint = { institutionCode: row.institutionCode, organisationName: row.institutionName, registrationNumber: null, organisationId: null, phase, family: row.family, version: null, status: "Active", endpoint: row.endpoint, totalRecords: parseNumber(coverage?.totalRecords), totalPages: parseNumber(coverage?.totalPages), pagesFetched: parseNumber(coverage?.pagesFetched) ?? undefined, recordsCollected: parseNumber(coverage?.recordsCollected) ?? undefined, partial: coverage?.partial === true, coverageReason: textValue(coverage?.reason) ?? undefined };
        const products = normalizePayload(payload, endpoint, row.fetchedAt.toISOString());
        if (products.length) byBank[row.institutionCode] = [...(byBank[row.institutionCode] ?? []), ...products];
      } catch { /* payload antigo inválido permanece ignorado */ }
    }
  } catch (error) {
    console.warn("[OpenFinance] Falha ao ler payloads anteriores:", error);
  }
  return byBank;
}

function markIqrOutliers(products: FinanceProduct[]) {
  const groups = new Map<string, FinanceProduct[]>();
  for (const product of products) {
    if (product.rateAvg === null || product.kind === "amount") continue;
    const key = `${product.category}|${product.metricKey ?? ""}|${product.kind}|${product.unit}|${product.base}|${product.periodicity}|${product.indexer ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), product]);
  }
  const outliers = new Set<string>();
  for (const group of groups.values()) {
    if (group.length < 8) continue;
    const values = group.map(product => product.rateAvg as number).sort((a, b) => a - b);
    const q = (p: number) => values[Math.min(values.length - 1, Math.floor((values.length - 1) * p))];
    const iqr = q(0.75) - q(0.25); const low = q(0.25) - 1.5 * iqr; const high = q(0.75) + 1.5 * iqr;
    for (const product of group) if ((product.rateAvg as number) < low || (product.rateAvg as number) > high) outliers.add(product.id);
  }
  return products.map(product => outliers.has(product.id) ? { ...product, isOutlier: true, dataQuality: "atypical" as const } : product);
}

function buildCoverageMatrix(products: FinanceProduct[], vertical: Vertical, endpointResults?: Array<{ endpoint: DirectoryEndpoint; success: boolean; products: FinanceProduct[]; reason?: string }>) {
  const categories = vertical === "conta" ? ["conta", "cartao", "cheque_especial", "emprestimo", "financiamento", "tarifa_avulsa"] : ["investimento"];
  const banks = new Map<string, { name: string; products: FinanceProduct[] }>();
  for (const product of products) banks.set(product.institutionCode, { name: product.institution, products: [...(banks.get(product.institutionCode)?.products ?? []), product] });
  for (const institution of institutions) if (!banks.has(institution.code)) banks.set(institution.code, { name: institution.name, products: [] });
  for (const result of endpointResults ?? []) {
    if (!banks.has(result.endpoint.institutionCode)) banks.set(result.endpoint.institutionCode, { name: result.endpoint.organisationName, products: [] });
  }
  const segments = vertical === "investimentos" ? ["nao_aplicavel" as const] : ["PF" as const, "PJ" as const];
  return [...banks.entries()].flatMap(([institutionCode, bank]) => categories.flatMap(category => segments.map(segment => {
    const rows = bank.products.filter(product => product.category === category && (product.segment ?? "nao_informado") === segment);
    const partial = rows.some(product => product.dataState === "parcial" || product.dataState === "sem_dado" || product.coverage === "parcial");
    const matchingResults = (endpointResults ?? []).filter(result => result.endpoint.institutionCode === institutionCode && categoryForFamily(result.endpoint.family) === category && segmentForFamily(result.endpoint.family) === segment);
    const failedResults = matchingResults.filter(result => !result.success);
    const emptyResults = matchingResults.filter(result => result.success && !result.products.length);
    const failed = rows.some(product => product.absenceReason === "falha_coleta") || failedResults.length > 0;
    const reason = rows.length
      ? failedResults.length ? `Falha na coleta mais recente; dados públicos anteriores podem ter sido preservados. ${failedResults.map(result => result.reason ?? "erro sem detalhe").join("; ")}`
        : emptyResults.length ? "Endpoint respondeu sem oferta normalizável; linhas anteriores válidas foram preservadas."
          : partial ? rows.find(product => product.coverageReason)?.coverageReason ?? "Coleta parcial; parte dos registros ou campos está indisponível." : "Dados normalizados de endpoint público confirmado."
      : failedResults.length ? `Falha na coleta: ${failedResults.map(result => result.reason ?? "erro sem detalhe").join("; ")}`
        : emptyResults.length ? "Endpoint respondeu, mas não forneceu ofertas/campos que pudessem ser normalizados."
          : endpointResults ? "Nenhum endpoint elegível desta família/segmento foi listado no diretório Open Finance Brasil."
            : "Sem linha pública persistida; o estado do endpoint não foi revalidado nesta exibição.";
    return {
      institution: bank.name,
      institutionCode,
      category,
      segment,
      state: rows.length ? partial || failed ? "parcial" as const : "com_dado" as const : failed ? "falha" as const : "sem_dado" as const,
      recordsCollected: rows.reduce((sum, row) => sum + (row.recordsCollected ?? 0), 0),
      totalRecords: rows.length ? rows.reduce((sum, row) => sum + (row.totalRecords ?? 0), 0) || null : null,
      reason,
      absenceDetail: rows.length ? undefined : reason,
    };
  })));
}

function productsFromPersistedBanks(actualByBank: Record<string, FinanceProduct[]>, vertical: Vertical, fetchedAt: string): FinanceProduct[] {
  const codes = new Set([...institutions.map(institution => institution.code), ...Object.keys(actualByBank)]);
  const products = [...codes].flatMap(code => {
    const actual = actualByBank[code] ?? [];
    if (!Object.prototype.hasOwnProperty.call(actualByBank, code)) return [];
    const seen = new Set<string>();
    const normalized = actual.filter(product => {
      const key = `${product.category}|${product.modality}|${product.metricKey ?? ""}|${product.kind}|${product.unit}|${product.base}|${product.periodicity}|${product.indexer ?? ""}|${product.technical?.sourceEndpoint ?? ""}|${product.offerIndex ?? 0}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const institution = getInstitution(code, normalized[0]?.institution ?? code);
    if (!institution) return normalized;
    // Categorias sem endpoint não são fabricadas: a ausência real permanece ausência.
    return normalized;
  });
  return markIqrOutliers(products);
}

async function readPersistedEndpoints(phase: Phase): Promise<DirectoryEndpoint[]> {
  const db = await getDb();
  if (!db) return [];
  try {
    const rows = await db.select().from(endpointInventory).where(eq(endpointInventory.phase, phase));
    return rows.map(row => ({ institutionCode: row.institutionCode, organisationName: row.organisationName, registrationNumber: row.registrationNumber, organisationId: row.organisationId, phase: row.phase, family: row.family, version: row.version, status: row.status, endpoint: row.endpoint }));
  } catch (error) {
    console.warn("[OpenFinance] Falha ao ler catálogo persistido:", error);
    return [];
  }
}

async function persistDirectory(endpoints: DirectoryEndpoint[], checkedAt: Date) {
  const db = await getDb();
  if (!db) return;
  await db.delete(endpointInventory);
  for (const endpoint of endpoints) {
    try {
      await db.insert(endpointInventory).values({ ...endpoint, endpoint: endpoint.endpoint, checkedAt }).onDuplicateKeyUpdate({ set: { organisationName: endpoint.organisationName, registrationNumber: endpoint.registrationNumber, organisationId: endpoint.organisationId, version: endpoint.version, status: endpoint.status, checkedAt } });
    } catch (error) {
      console.warn("[OpenFinance] Falha ao persistir inventário:", error);
    }
  }
}

async function persistParticipants(participants: DirectoryParticipant[], discoveredAt: Date) {
  const db = await getDb();
  if (!db) return;
  for (const participant of participants) {
    try {
      await db.insert(openFinanceParticipants).values({
        organisationId: participant.organisationId,
        organisationName: participant.organisationName,
        registrationNumber: participant.registrationNumber,
        status: participant.status,
        families: JSON.stringify(participant.families),
        authorisationServers: JSON.stringify(participant.authorisationServers),
        discoveredAt,
      }).onDuplicateKeyUpdate({
        set: {
          organisationName: participant.organisationName,
          registrationNumber: participant.registrationNumber,
          status: participant.status,
          families: JSON.stringify(participant.families),
          authorisationServers: JSON.stringify(participant.authorisationServers),
          discoveredAt,
        },
      });
    } catch (error) {
      console.warn("[OpenFinance] Falha ao persistir participante:", error);
    }
  }
}

async function persistEndpointCatalog(endpoints: DirectoryCatalogEndpoint[], discoveredAt: Date) {
  const db = await getDb();
  if (!db) return;
  await db.delete(openFinanceEndpointCatalog);
  for (const endpoint of endpoints) {
    try {
      await db.insert(openFinanceEndpointCatalog).values({
        ...endpoint,
        phase: endpoint.phase,
        modality: endpoint.modality,
        version: endpoint.version,
        directoryStatus: endpoint.directoryStatus,
        discoveredAt,
      });
    } catch (error) {
      console.warn("[OpenFinance] Falha ao persistir catálogo de endpoint:", error);
    }
  }
}

async function persistEndpointResult(endpoint: DirectoryEndpoint, result: { status: number | null; payload?: string; error?: string }, fetchedAt: Date) {
  const db = await getDb();
  if (!db) return;
  const values = { institutionCode: endpoint.institutionCode, institutionName: getInstitution(endpoint.institutionCode)?.name ?? endpoint.organisationName, phase: endpoint.phase, family: endpoint.family, endpoint: endpoint.endpoint, httpStatus: result.status, payload: result.payload ?? null, error: result.error ?? null, fetchedAt };
  try {
    if (result.payload) {
      await db.insert(openDataPayloads).values(values).onDuplicateKeyUpdate({ set: { institutionName: values.institutionName, httpStatus: values.httpStatus, payload: values.payload, error: null, fetchedAt } });
    } else {
      await db.insert(openDataPayloads).values(values).onDuplicateKeyUpdate({ set: { institutionName: values.institutionName, httpStatus: values.httpStatus, error: values.error } });
    }
  } catch (error) {
    console.warn("[OpenFinance] Falha ao persistir resposta:", error);
  }
}

async function fetchEndpoint(endpoint: DirectoryEndpoint, fetchedAt: Date) {
  const started = Date.now();
  const origin = new URL(endpoint.endpoint).origin;
  const pages: unknown[] = [];
  const visitedUrls = new Set<string>();
  let nextUrl = new URL(endpoint.endpoint);
  if (!nextUrl.searchParams.has("page-size")) nextUrl.searchParams.set("page-size", "100");
  let responseStatus: number | null = null;
  let lastError: string | null = null;
  let officialTotalPages: number | null = null;
  let officialTotalRecords: number | null = null;
  let stopReason: string | null = null;
  for (let page = 0; page < 60 && nextUrl && Date.now() - started < 90_000; page += 1) {
    const requestUrl = nextUrl.toString();
    if (visitedUrls.has(requestUrl)) { nextUrl = null as unknown as URL; stopReason = "links.next repetido antes do total oficial"; break; }
    visitedUrls.add(requestUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), BANK_TIMEOUT_MS);
    try {
      const response = await fetch(nextUrl, { headers: { Accept: "application/json", "User-Agent": "RadarOpenFinance/1.0" }, signal: controller.signal });
      responseStatus = response.status;
      const body = await response.text();
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const parsed = JSON.parse(body) as unknown;
      const record = asRecord(parsed);
      const loanVersion = endpoint.version?.replace(/^v/i, "");
      if (/^opendata-loans_/i.test(endpoint.family) && (!loanVersion || loanVersion === "1.1.0")) {
        const schemaErrors = validateOpenDataLoansPage(parsed, endpoint.family);
        if (schemaErrors.length) throw new Error(`Resposta incompatível com OAS Loans v1.1.0: ${schemaErrors.slice(0, 5).join("; ")}`);
      }
      pages.push(parsed);
      const meta = asRecord(record?.meta);
      officialTotalPages ??= parseNumber(meta?.totalPages);
      officialTotalRecords ??= parseNumber(meta?.totalRecords);
      if (officialTotalPages !== null && pages.length >= officialTotalPages) { nextUrl = null as unknown as URL; break; }
      const candidate = textValue(asRecord(record?.links)?.next);
      if (!candidate) { nextUrl = null as unknown as URL; break; }
      const candidateUrl = new URL(candidate, nextUrl);
      if (candidateUrl.origin !== origin) { nextUrl = null as unknown as URL; break; }
      if (!candidateUrl.searchParams.has("page-size")) candidateUrl.searchParams.set("page-size", "100");
      nextUrl = candidateUrl;
    } catch (error) {
      lastError = error instanceof Error ? error.name === "AbortError" ? `timeout após ${BANK_TIMEOUT_MS / 1000}s` : error.message : String(error);
      stopReason = lastError;
      break;
    } finally { clearTimeout(timer); }
  }
  if (!nextUrl && officialTotalPages !== null && pages.length < officialTotalPages) stopReason = "paginação interrompida antes do total oficial";
  if (pages.length >= 60 && nextUrl) stopReason = "limite de 60 páginas atingido";
  if (Date.now() - started >= 90_000 && nextUrl) stopReason = "limite de 90 segundos atingido";
  const recordsCollected = pages.reduce<number>((sum, page) => {
    const data = asRecord(page)?.data;
    return sum + (Array.isArray(data) ? data.length : 0);
  }, 0);
  const partial = Boolean(stopReason) || (officialTotalPages !== null && pages.length < officialTotalPages) || (officialTotalRecords !== null && recordsCollected < officialTotalRecords);
  if (!pages.length) {
    await persistEndpointResult(endpoint, { status: responseStatus, error: lastError ?? "limite de paginação/tempo excedido" }, fetchedAt);
    return { endpoint, success: false, products: [] as FinanceProduct[], reason: lastError ?? "limite de paginação/tempo excedido" };
  }
  const first = asRecord(pages[0]);
  const records = pages.flatMap(page => { const value = asRecord(page); return Array.isArray(value?.data) ? value.data : []; });
  let dataOffset = 0;
  const sourcePages = pages.map((page, fetchIndex) => {
    const response = asRecord(page);
    const pageRecords = Array.isArray(response?.data) ? response.data : [];
    const descriptor = { fetchIndex, dataOffset, recordCount: pageRecords.length, links: response?.links ?? null, meta: response?.meta ?? null };
    dataOffset += pageRecords.length;
    return descriptor;
  });
  const merged = { ...(first ?? {}), data: records, sourcePages, coverage: { totalRecords: officialTotalRecords, totalPages: officialTotalPages, pagesFetched: pages.length, recordsCollected: records.length, partial, reason: stopReason } };
  await persistEndpointResult(endpoint, { status: responseStatus, payload: JSON.stringify(merged) }, fetchedAt);
  const coveredEndpoint = { ...endpoint, totalRecords: officialTotalRecords, totalPages: officialTotalPages, pagesFetched: pages.length, recordsCollected, partial, coverageReason: stopReason ?? undefined };
  return { endpoint: coveredEndpoint, success: true, products: normalizePayload(merged, coveredEndpoint, fetchedAt.toISOString()), pagesFetched: pages.length, partial };
}
async function mapConcurrent<T, R>(items: T[], concurrency: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index]);
    }
  });
  await Promise.all(runners);
  return results;
}

async function persistSnapshot(vertical: Vertical, products: FinanceProduct[], meta: SnapshotMeta) {
  const db = await getDb();
  if (!db) return;
  try {
    await db.insert(marketSnapshots).values({ vertical, payload: JSON.stringify(products), source: "public-directory", participantsCount: meta.participantsCount, endpointsDiscovered: meta.endpointsDiscovered ?? 0, endpointsSucceeded: meta.endpointsSucceeded ?? 0, endpointsFailed: meta.endpointsFailed ?? 0, fetchedAt: new Date(meta.fetchedAt) });
  } catch (error) {
    console.warn(`[OpenFinance] Falha ao persistir snapshot vertical=${vertical} produtos=${products.length} fonte=${meta.source}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export async function getMarketSnapshot(vertical: Vertical) {
  if (!cache[vertical]) {
    const persisted = await readPersistedSnapshot(vertical);
    if (persisted) {
      cache[vertical] = persisted.products;
      metadata[vertical] = persisted.meta;
    }
  }
  if (!cache[vertical]) {
    cache[vertical] = [];
    metadata[vertical] = defaultMeta(vertical);
  }
  return { products: cache[vertical]!, meta: metadata[vertical]! };
}

async function refreshMarketSnapshotInternal(vertical: Vertical, options: RefreshOptions = {}): Promise<RefreshResult> {
  const current = await getMarketSnapshot(vertical);
  const lastSuccess = new Date(current.meta.fetchedAt).getTime();
  if (!process.env.OPENFINANCE_FORCE_SYNC && lastSuccess > 0 && Date.now() - lastSuccess < COOLDOWN_MS) {
    return { ...current, cooldown: true, message: "As taxas já foram sincronizadas há menos de 30 minutos (dados atualizados)" };
  }

  const startedAt = new Date();
  const phase: Phase = vertical === "conta" ? "fase1" : "fase4a";
  let endpoints: DirectoryEndpoint[];
  let participantsCount = current.meta.participantsCount;
  if (options.rediscover) {
    let collected: DirectoryCollection;
    try { collected = await collectDirectory(); }
    catch (error) { return { ...current, message: `Não foi possível consultar o diretório oficial agora: ${error instanceof Error ? error.message : String(error)}` }; }
    await persistParticipants(collected.participants, startedAt);
    await persistEndpointCatalog(collected.catalogEndpoints, startedAt);
    await persistDirectory(collected.endpoints, startedAt);
    endpoints = collected.endpoints.filter(endpoint => endpoint.phase === phase);
    participantsCount = collected.participantsCount;
  } else {
    endpoints = await readPersistedEndpoints(phase);
    if (!endpoints.length) return { ...current, message: "Nenhum endpoint conhecido está persistido para esta vertical; a descoberta será feita na próxima rotina automática." };
  }

  const results = await mapConcurrent(endpoints, 3, endpoint => fetchEndpoint(endpoint, startedAt));
  const succeeded = results.filter(result => result.success).length;
  const failed = results.length - succeeded;
  if (succeeded === 0) {
    const meta = { ...current.meta, endpointsDiscovered: endpoints.length, endpointsSucceeded: 0, endpointsFailed: failed, failedEndpoints: failed, coverageMatrix: buildCoverageMatrix(current.products, vertical, results) };
    metadata[vertical] = meta;
    return { ...current, meta, message: endpoints.length ? "Nenhum endpoint respondeu nesta tentativa; os últimos dados válidos foram preservados." : "Nenhum endpoint elegível foi encontrado para esta vertical." };
  }
  const actualByBank = await readPersistedActualProducts(vertical);
  for (const result of results) if (result.products.length) actualByBank[result.endpoint.institutionCode] = [...(actualByBank[result.endpoint.institutionCode] ?? []), ...result.products];
  const products = productsFromPersistedBanks(actualByBank, vertical, startedAt.toISOString());
  const source = "public-directory" as const;
  const meta: SnapshotMeta = { source, sourceLabel: "Open Finance Brasil · cache normalizado", fetchedAt: startedAt.toISOString(), participantsCount, endpointsDiscovered: endpoints.length, endpointsSucceeded: succeeded, endpointsFailed: failed, persistedEndpoints: succeeded, failedEndpoints: failed, coverageMatrix: buildCoverageMatrix(products, vertical, results), snapshotBytes: Buffer.byteLength(JSON.stringify(products), "utf8") };
  cache[vertical] = products.map(product => ({ ...product, lastUpdated: product.lastUpdated || startedAt.toISOString() }));
  metadata[vertical] = meta;
  await persistSnapshot(vertical, cache[vertical]!, meta);
  return { products: cache[vertical]!, meta };
}

export async function refreshMarketSnapshot(vertical: Vertical, options: RefreshOptions = {}) {
  if (inFlight[vertical]) return inFlight[vertical]!;
  const promise = refreshMarketSnapshotInternal(vertical, options).finally(() => { delete inFlight[vertical]; });
  inFlight[vertical] = promise;
  return promise;
}
export async function rebuildMarketSnapshotFromPayloads(vertical: Vertical): Promise<RefreshResult> {
  const current = await getMarketSnapshot(vertical);
  const actualByBank = await readPersistedActualProducts(vertical);
  const rebuiltAt = new Date().toISOString();
  const products = productsFromPersistedBanks(actualByBank, vertical, rebuiltAt);
  const hasActual = products.some(product => product.source === "public-directory");
  if (!hasActual) return current;
  const meta: SnapshotMeta = { ...current.meta, source: "public-directory", sourceLabel: "Open Finance Brasil · cache normalizado", fetchedAt: rebuiltAt, coverageMatrix: buildCoverageMatrix(products, vertical), snapshotBytes: Buffer.byteLength(JSON.stringify(products), "utf8") };
  cache[vertical] = products;
  metadata[vertical] = meta;
  await persistSnapshot(vertical, products, meta);
  return { products, meta };
}

type ExpandedAttemptStatus = "success" | "empty" | "failed" | "timeout";

async function fetchCatalogEndpoint(row: typeof openFinanceEndpointCatalog.$inferSelect, worker: number, attemptedAt: Date) {
  const db = await getDb();
  if (!db || !row.phase) return { status: "failed" as ExpandedAttemptStatus, worker };
  const [attempt] = await db.insert(openFinanceEndpointAttempts).values({
    endpointCatalogId: row.id,
    worker,
    institutionCode: row.institutionCode,
    organisationName: row.organisationName,
    phase: row.phase,
    family: row.family,
    endpoint: row.endpoint,
    status: "pending",
    attemptedAt,
  }).$returningId();
  const endpoint: DirectoryEndpoint = {
    institutionCode: row.institutionCode,
    organisationName: row.organisationName,
    registrationNumber: row.registrationNumber,
    organisationId: row.organisationId,
    phase: row.phase as Phase,
    family: row.family,
    version: row.version,
    status: row.directoryStatus,
    endpoint: row.endpoint,
  };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), BANK_TIMEOUT_MS);
  let responseStatus: number | null = null;
  let status: ExpandedAttemptStatus = "failed";
  let error: string | null = null;
  let payloadAccepted = 0;
  try {
    const response = await fetch(row.endpoint, { headers: { Accept: "application/json", "User-Agent": "RadarOpenFinance/1.0" }, signal: controller.signal });
    responseStatus = response.status;
    const body = await response.text();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const parsed = JSON.parse(body) as unknown;
    payloadAccepted = 1;
    const products = normalizePayload(parsed, endpoint, attemptedAt.toISOString());
    await persistEndpointResult(endpoint, { status: response.status, payload: body }, attemptedAt);
    status = products.length ? "success" : "empty";
  } catch (cause) {
    error = cause instanceof Error
      ? cause.name === "AbortError" ? `timeout após ${BANK_TIMEOUT_MS / 1000}s` : cause.message
      : String(cause);
    status = error.startsWith("timeout") ? "timeout" : "failed";
    await persistEndpointResult(endpoint, { status: responseStatus, error }, attemptedAt);
  } finally {
    clearTimeout(timer);
  }
  await db.update(openFinanceEndpointAttempts).set({ status, httpStatus: responseStatus, error, payloadAccepted, completedAt: new Date() }).where(eq(openFinanceEndpointAttempts.id, attempt.id));
  return { status, worker };
}

export async function collectEligibleEndpointCatalog() {
  const db = await getDb();
  if (!db) return { total: 0, workers: [], statuses: {} as Record<string, number> };
  const rows = await db.select().from(openFinanceEndpointCatalog).where(eq(openFinanceEndpointCatalog.selectionStatus, "eligible"));
  const partitions: Array<typeof rows> = [[], [], []];
  rows.forEach((row, index) => partitions[index % 3].push(row));
  const attemptedAt = new Date();
  const results = await Promise.all(partitions.map(async (partition, index) => {
    const worker = index + 1;
    return mapConcurrent(partition, 8, row => fetchCatalogEndpoint(row, worker, attemptedAt));
  }));
  const statuses: Record<string, number> = {};
  for (const result of results.flat()) statuses[result.status] = (statuses[result.status] ?? 0) + 1;
  await rebuildMarketSnapshotFromPayloads("conta");
  await rebuildMarketSnapshotFromPayloads("investimentos");
  return {
    total: rows.length,
    workers: partitions.map((partition, index) => ({ worker: index + 1, assigned: partition.length })),
    statuses,
  };
}
