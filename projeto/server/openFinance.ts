import { desc, eq } from "drizzle-orm";
import { commercialLabelForFamily, getFallbackProducts, getInstitution, institutions, type DataSource, type FinanceProduct, type ProductCategory, type SnapshotMeta, type Vertical } from "@shared/openFinance";
import { getDb } from "./db";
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
const SUPPORTED_ENDPOINT_PATH = /\/opendata-(?:accounts|creditcards|credit-cards|loans|financings|unarranged|investments)\//i;

function defaultMeta(): SnapshotMeta {
  return {
    source: "fallback",
    sourceLabel: "Aguardando primeira sincronização",
    fetchedAt: "1970-01-01T00:00:00.000Z",
    participantsCount: null,
    endpointsDiscovered: 0,
    endpointsSucceeded: 0,
    endpointsFailed: 0,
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

function categoryLabelForFamily(family: string) {
  if (family.includes("accounts")) return "Conta";
  if (family.includes("creditcards")) return "Cartões";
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
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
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
  } finally {
    clearTimeout(timer);
  }
}

function verticalForPhase(phase: Phase): Vertical {
  return phase === "fase1" ? "conta" : "investimentos";
}

function categoryForFamily(family: string): ProductCategory {
  if (family.includes("accounts")) return "Conta";
  if (family.includes("creditcards")) return "Cartões";
  if (family.includes("loans")) return "Empréstimos";
  if (family.includes("financings")) return "Financiamentos";
  if (family.includes("unarranged")) return "Cheque especial";
  if (family.includes("bank-fixed-incomes")) return "Renda fixa bancária";
  if (family.includes("credit-fixed-incomes")) return "Renda fixa de crédito";
  if (family.includes("funds")) return "Fundos";
  if (family.includes("treasure-titles")) return "Tesouro";
  if (family.includes("variable-incomes")) return "Renda Variável";
  if (family.includes("pension")) return "Previdência";
  if (family.includes("insurance")) return "Seguros";
  if (family.includes("exchange")) return "Câmbio";
  if (family.includes("acquiring")) return "Adquirência";
  if (family.includes("invoicefinancing")) return "Antecipação de recebíveis";
  if (family.includes("capitalization")) return "Capitalização";
  if (family.includes("coe")) return "COE";
  return "Renda Fixa";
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

type NumericObservation = {
  value: number;
  kind: "fee" | "rate" | "amount";
  unit: "R$" | "%";
  periodicity: string;
  path: string;
  label: string;
};

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function parseNumber(value: unknown) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const normalized = value.trim().replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function familyKind(path: string, family: string): "fee" | "rate" | "amount" | null {
  const p = path.toLowerCase();
  const investment = family.includes("investments");
  if (/(minimumamount|maximumamount|minimumbalance|ticket|limit|eventlimitquantity|freeeventquantity|redemptionterm|expirationperiod|graceperiod)/.test(p)) return "amount";
  if (investment && /(minimumamount|amount|quotationdays|paymentdays)/.test(p) && !/(fee|rate|remuneration)/.test(p)) return "amount";
  if (/(interestrates|interest\.rates|incomeRates|remuneration|adminfee|performancefee|minimumrate|maximumrate|referentialrate|application.*(indexer|customers)\.rate)/i.test(p)) return "rate";
  if (/(fees|fee|tariff|tarifa|anuidade|monthlyfee|brokerage|commission)/.test(p) && /(value|rate|fee|minimum|maximum|amount|monthlyfee)/.test(p)) return "fee";
  if (investment && /(rate|yield|rentabilidade|remuneration)/.test(p)) return "rate";
  return null;
}

function periodicityFromInterval(value: unknown) {
  const interval = String(value ?? "").toLowerCase();
  if (/month|mensal|mes|mês/.test(interval)) return "mensal";
  if (/year|annual|anual|ano/.test(interval)) return "anual";
  if (/event|ordem|transaction|evento/.test(interval)) return "por evento";
  if (/day|di[aá]rio/.test(interval)) return "diária";
  return interval && interval !== "undefined" ? interval : "sem periodicidade informada";
}

function intervalIndex(payload: unknown) {
  const map = new Map<string, string>();
  const visit = (value: unknown, path = "") => {
    if (Array.isArray(value)) return value.forEach((item, index) => visit(item, `${path}[${index}]`));
    const record = asRecord(value); if (!record) return;
    const interval = record.interval;
    if (interval !== undefined) map.set(path, periodicityFromInterval(interval));
    for (const [key, item] of Object.entries(record)) visit(item, path ? `${path}.${key}` : key);
  };
  visit(payload); return map;
}

function observationForEntry(entry: { path: string; value: unknown }, family: string, intervals: Map<string, string>): NumericObservation | null {
  const value = parseNumber(entry.value); if (value === null) return null;
  const kind = familyKind(entry.path, family); if (!kind) return null;
  const path = entry.path;
  const arrayPrefix = path.replace(/\.(?:value|rate|monthlyFee|minimumRate|maximumRate|amount|minimum|maximum)$/, "");
  const periodicity = intervals.get(arrayPrefix.replace(/\.(?:customers|indexer)$/, "")) ??
    (kind === "rate" && /cdi/i.test(path) ? "do CDI" : /annual|a\.a|year/i.test(path) ? "a.a." : /monthly|a\.m|month/i.test(path) ? "a.m." : kind === "amount" ? "não se aplica" : "sem periodicidade informada");
  const unit = kind === "rate" ? "%" : "R$";
  const label = kind === "fee" ? "Tarifa" : kind === "rate" ? "Taxa/rentabilidade" : "Valor de operação";
  return { value, kind, unit, periodicity, path, label };
}

function hasExplicitZeroSignal(item: unknown) {
  return scalarEntries(item).some(entry => {
    const path = entry.path.toLowerCase(); const value = String(entry.value).toLowerCase();
    return /free|gratuit|zero|waiv|exempt|isfree|is_zero|sem_custo/.test(path) && (entry.value === true || value === "true" || value === "zero" || value === "0");
  });
}

export function normalizePayload(payload: unknown, endpoint: DirectoryEndpoint, fetchedAt: string): FinanceProduct[] {
  const root = asRecord(payload);
  const data = root && Array.isArray(root.data) ? root.data : Array.isArray(payload) ? payload : [];
  const institution = getInstitution(endpoint.institutionCode, endpoint.organisationName); if (!institution) return [];
  return data.slice(0, 250).flatMap((item, offerIndex) => {
    const intervals = intervalIndex(item);
    const observations = scalarEntries(item).flatMap(entry => { const observation = observationForEntry(entry, endpoint.family, intervals); return observation ? [observation] : []; });
    if (!observations.length) return [];
    const groups = new Map<string, NumericObservation[]>();
    for (const observation of observations) { const key = `${observation.kind}|${observation.unit}|${observation.periodicity}`; groups.set(key, [...(groups.get(key) ?? []), observation]); }
    const selected = [...groups.values()].sort((a, b) => b.length - a.length)[0] ?? [];
    const values = (hasExplicitZeroSignal(item) ? selected : selected.filter(observation => observation.value !== 0)).map(observation => observation.value);
    const missing = values.length === 0; const min = missing ? null : Math.min(...values); const max = missing ? null : Math.max(...values); const avg = missing ? null : median(values);
    const kind = selected[0]?.kind ?? "fee"; const isOutlier = Boolean((kind === "fee" && max !== null && max > 2000) || (avg !== null && values.length >= 3 && (max! > avg * 4 || (min! > 0 && min! < avg / 4))));
    const productLabel = commercialLabelForFamily(endpoint.family, categoryForFamily(endpoint.family));
    const sourcePath = selected[0]?.path ?? "";
    return [{
      id: `${endpoint.institutionCode}-${endpoint.phase}-${endpoint.family}-${stableHash(endpoint.endpoint)}-${offerIndex}`.replace(/[^a-z0-9-]/gi, "-"),
      institution: institution.name, institutionCode: endpoint.institutionCode, isSofisa: institution.isSofisa, vertical: verticalForPhase(endpoint.phase), category: categoryForFamily(endpoint.family), product: `${productLabel}${offerIndex > 0 ? ` · Oferta ${offerIndex + 1}` : ""}`,
      rateMin: kind === "amount" ? null : min, rateAvg: kind === "amount" ? null : avg, rateMax: kind === "amount" ? null : max,
      amountMin: kind === "amount" ? min : null, amountMax: kind === "amount" ? max : null, kind, family: endpoint.family, modality: modalityForFamily(endpoint.family), sourcePath, sourceEndpoint: endpoint.endpoint, offerIndex,
      unit: selected[0].unit, periodicity: selected[0].periodicity, detail: `${selected[0].label} em ${sourcePath}`, source: "public-directory" as const, lastUpdated: fetchedAt, isOutlier, dataQuality: missing ? "missing" : isOutlier ? "atypical" : "valid",
    } satisfies FinanceProduct];
  });
}

async function readPersistedSnapshot(vertical: Vertical) {
  const db = await getDb();
  if (!db) return null;
  try {
    const rows = await db.select().from(marketSnapshots).where(eq(marketSnapshots.vertical, vertical)).orderBy(desc(marketSnapshots.fetchedAt)).limit(1);
    const snapshot = rows[0];
    if (!snapshot) return null;
    const parsed = JSON.parse(snapshot.payload) as FinanceProduct[];
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return { products: parsed, meta: { source: snapshot.source as DataSource, sourceLabel: snapshot.source === "public-directory" ? "Open Finance Brasil · cache normalizado" : "Base de referência · fallback local", fetchedAt: snapshot.fetchedAt.toISOString(), participantsCount: snapshot.participantsCount, endpointsDiscovered: snapshot.endpointsDiscovered ?? 0, endpointsSucceeded: snapshot.endpointsSucceeded ?? 0, endpointsFailed: snapshot.endpointsFailed ?? 0 } satisfies SnapshotMeta };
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
        const endpoint: DirectoryEndpoint = { institutionCode: row.institutionCode, organisationName: row.institutionName, registrationNumber: null, organisationId: null, phase, family: row.family, version: null, status: "Active", endpoint: row.endpoint };
        const products = normalizePayload(JSON.parse(row.payload), endpoint, row.fetchedAt.toISOString());
        if (products.length) byBank[row.institutionCode] = [...(byBank[row.institutionCode] ?? []), ...products];
      } catch { /* payload antigo inválido permanece ignorado */ }
    }
  } catch (error) {
    console.warn("[OpenFinance] Falha ao ler payloads anteriores:", error);
  }
  return byBank;
}

function productsFromPersistedBanks(actualByBank: Record<string, FinanceProduct[]>, vertical: Vertical, fetchedAt: string): FinanceProduct[] {
  const categories: ProductCategory[] = vertical === "conta"
    ? ["Conta", "Cartões", "Crédito"]
    : ["Renda Fixa", "Fundos", "Renda Variável", "COE"];
  const codes = new Set([...institutions.map(institution => institution.code), ...Object.keys(actualByBank)]);
  return [...codes].flatMap(code => {
    const actual = actualByBank[code] ?? [];
    const seen = new Set<string>();
    const normalized = actual.filter(product => {
      const key = `${product.product}|${product.category}|${product.unit}|${product.periodicity}|${product.family ?? ""}|${product.sourceEndpoint ?? ""}|${product.offerIndex ?? 0}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const institution = getInstitution(code, normalized[0]?.institution ?? code);
    if (!institution) return normalized;
    const availableCategories = new Set(normalized.map(product => product.category));
    const unavailable = categories
      .filter(category => !availableCategories.has(category))
      .map(category => ({
        kind: vertical === "conta" && category !== "Crédito" ? "fee" as const : "rate" as const,
        family: `unavailable-${category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        modality: "PF",
        sourcePath: "",
        offerIndex: 0,
        id: `${code}-${vertical}-unavailable-${category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
        institution: institution.name,
        institutionCode: code,
        isSofisa: institution.isSofisa,
        vertical,
        category,
        product: `${category} · dados não disponíveis`,
        rateMin: null,
        rateAvg: null,
        rateMax: null,
        unit: "—",
        periodicity: "não se aplica",
        detail: "Nenhum dado público válido foi persistido para esta categoria na última coleta.",
        source: "fallback" as const,
        lastUpdated: fetchedAt,
        dataQuality: "unavailable",
      } satisfies FinanceProduct));
    return [...normalized, ...unavailable];
  });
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
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), BANK_TIMEOUT_MS);
  let responseStatus: number | null = null;
  try {
    const response = await fetch(endpoint.endpoint, { headers: { Accept: "application/json", "User-Agent": "RadarOpenFinance/1.0" }, signal: controller.signal });
    responseStatus = response.status;
    const body = await response.text();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const parsed = JSON.parse(body) as unknown;
    await persistEndpointResult(endpoint, { status: response.status, payload: body }, fetchedAt);
    return { endpoint, success: true, products: normalizePayload(parsed, endpoint, fetchedAt.toISOString()) };
  } catch (error) {
    const message = error instanceof Error ? error.name === "AbortError" ? `timeout após ${BANK_TIMEOUT_MS / 1000}s` : error.message : String(error);
    await persistEndpointResult(endpoint, { status: responseStatus, error: message }, fetchedAt);
    return { endpoint, success: false, products: [] as FinanceProduct[] };
  } finally {
    clearTimeout(timer);
  }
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
    await db.insert(marketSnapshots).values({ vertical, payload: JSON.stringify(products), source: meta.source, participantsCount: meta.participantsCount, endpointsDiscovered: meta.endpointsDiscovered ?? 0, endpointsSucceeded: meta.endpointsSucceeded ?? 0, endpointsFailed: meta.endpointsFailed ?? 0, fetchedAt: new Date(meta.fetchedAt) });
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
    cache[vertical] = getFallbackProducts(vertical);
    metadata[vertical] = defaultMeta();
  }
  return { products: cache[vertical]!, meta: metadata[vertical]! };
}

async function refreshMarketSnapshotInternal(vertical: Vertical): Promise<RefreshResult> {
  const current = await getMarketSnapshot(vertical);
  const lastSuccess = new Date(current.meta.fetchedAt).getTime();
  if (!process.env.OPENFINANCE_FORCE_SYNC && lastSuccess > 0 && Date.now() - lastSuccess < COOLDOWN_MS) {
    return { ...current, cooldown: true, message: "As taxas já foram sincronizadas há menos de 30 minutos (dados atualizados)" };
  }

  const startedAt = new Date();
  let collected: DirectoryCollection;
  try {
    collected = await collectDirectory();
  } catch (error) {
    return { ...current, message: `Não foi possível consultar o diretório oficial agora: ${error instanceof Error ? error.message : String(error)}` };
  }

  await persistParticipants(collected.participants, startedAt);
  await persistEndpointCatalog(collected.catalogEndpoints, startedAt);
  await persistDirectory(collected.endpoints, startedAt);
  const phase: Phase = vertical === "conta" ? "fase1" : "fase4a";
  const endpoints = collected.endpoints.filter(endpoint => endpoint.phase === phase);
  const results = await mapConcurrent(endpoints, 8, endpoint => fetchEndpoint(endpoint, startedAt));
  const succeeded = results.filter(result => result.success).length;
  const failed = results.length - succeeded;
  if (succeeded === 0) {
    return { ...current, message: endpoints.length ? "Nenhum endpoint respondeu nesta tentativa; os últimos dados válidos foram preservados." : "Nenhum endpoint elegível foi encontrado para esta vertical." };
  }
  const actualByBank = await readPersistedActualProducts(vertical);
  for (const result of results) {
    if (result.products.length) actualByBank[result.endpoint.institutionCode] = [...(actualByBank[result.endpoint.institutionCode] ?? []), ...result.products];
  }

  const products = productsFromPersistedBanks(actualByBank, vertical, startedAt.toISOString());
  const source: DataSource = succeeded > 0 ? "public-directory" : "fallback";
  const meta: SnapshotMeta = { source, sourceLabel: source === "public-directory" ? "Open Finance Brasil · cache normalizado" : "Diretório consultado · últimos dados válidos preservados", fetchedAt: startedAt.toISOString(), participantsCount: collected.participantsCount, endpointsDiscovered: endpoints.length, endpointsSucceeded: succeeded, endpointsFailed: failed };
  cache[vertical] = products.map(product => ({ ...product, lastUpdated: product.lastUpdated || startedAt.toISOString() }));
  metadata[vertical] = meta;
  await persistSnapshot(vertical, cache[vertical]!, meta);
  return { products: cache[vertical]!, meta };
}

export async function rebuildMarketSnapshotFromPayloads(vertical: Vertical): Promise<RefreshResult> {
  const current = await getMarketSnapshot(vertical);
  const actualByBank = await readPersistedActualProducts(vertical);
  const rebuiltAt = new Date().toISOString();
  const products = productsFromPersistedBanks(actualByBank, vertical, rebuiltAt);
  const hasActual = products.some(product => product.source === "public-directory");
  if (!hasActual) return current;
  const meta: SnapshotMeta = { ...current.meta, source: "public-directory", sourceLabel: "Open Finance Brasil · cache normalizado", fetchedAt: rebuiltAt };
  cache[vertical] = products;
  metadata[vertical] = meta;
  await persistSnapshot(vertical, products, meta);
  return { products, meta };
}

export async function refreshMarketSnapshot(vertical: Vertical): Promise<RefreshResult> {
  if (inFlight[vertical]) return inFlight[vertical]!;
  const promise = refreshMarketSnapshotInternal(vertical);
  inFlight[vertical] = promise;
  try {
    return await promise;
  } finally {
    delete inFlight[vertical];
  }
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
