export type Vertical = "conta" | "investimentos";

export type ProductCategory =
  | "conta"
  | "cartao"
  | "cheque_especial"
  | "emprestimo"
  | "financiamento"
  | "tarifa_avulsa"
  | "investimento"
  | "Conta"
  | "Cartões"
  | "Crédito"
  | "Empréstimos"
  | "Financiamentos"
  | "Cheque especial"
  | "Renda Fixa"
  | "Renda fixa bancária"
  | "Renda fixa de crédito"
  | "Fundos"
  | "Tesouro"
  | "Renda Variável"
  | "Previdência"
  | "Seguros"
  | "Câmbio"
  | "Adquirência"
  | "Antecipação de recebíveis"
  | "Capitalização"
  | "COE"
  | "Outros dados abertos";

export type DataSource = "fallback" | "public-directory" | "unavailable";

export type FinanceProductKind = "fee" | "rate" | "amount";
export type Segment = "PF" | "PJ" | "nao_informado" | "nao_aplicavel";
export type InvestmentType = "CDB" | "LCI" | "LCA" | "LC" | "tesouro" | "fundo" | "renda_variavel" | "outro";
export type DataState = "confirmado" | "parcial" | "desatualizado" | "ilustrativo" | "sem_dado";
export type AbsenceReason = "nao_publicado" | "falha_coleta" | "nao_aplicavel" | "nao_coletado" | "taxa_nao_informada";
export type CoverageState = "com_dado" | "parcial" | "sem_dado" | "falha";
export type OfficialFieldMapping = {
  schemaFamily: string;
  schemaVersion: string | null;
  jsonPath: string;
  meaning: string;
  wireFormat: string;
  conversion: string;
};
export type TechnicalOrigin = { sourcePath?: string; sourceEndpoint?: string; family?: string; serviceCode?: string | null; trigger?: string | null; official?: OfficialFieldMapping };
export type CoverageMatrixEntry = { institution: string; institutionCode: string; category: string; segment: Segment; state: CoverageState; recordsCollected: number; totalRecords: number | null; reason: string; absenceDetail?: string };

export type FinanceProduct = {
  id: string;
  institution: string;
  institutionCode: string;
  isSofisa: boolean;
  vertical: Vertical;
  category: ProductCategory;
  product: string;
  offerName?: string;
  metricLabel?: string;
  metricKey?: string;
  segment?: Segment;
  investmentType?: InvestmentType;
  dataState?: DataState;
  comparable?: boolean;
  absenceReason?: AbsenceReason;
  absenceDetail?: string;
  base?: string;
  indexer?: string | null;
  indexerMultiplier?: number | null;
  indexerComponentAvg?: number | null;
  tierCount?: number;
  tier?: string | null;
  trigger?: string | null;
  valueMethod?: "weighted" | "median" | "direct" | "not_applicable";
  coverage?: "completo" | "parcial" | "unavailable";
  coverageReason?: string;
  recordsCollected?: number;
  totalRecords?: number | null;
  termBucket?: string | null;
  graceBucket?: string | null;
  redemptionTerm?: string | null;
  liquidityBucket?: "diaria" | "com_carencia" | "no_vencimento" | "nao_informada";
  graceText?: string | null;
  termText?: string | null;
  minimumAmount?: number | null;
  maximumAmount?: number | null;
  technical?: TechnicalOrigin;
  rateMin: number | null;
  rateAvg: number | null;
  rateMax: number | null;
  amountMin?: number | null;
  amountMax?: number | null;
  kind?: FinanceProductKind;
  family?: string;
  modality?: string | null;
  sourcePath?: string;
  sourceEndpoint?: string;
  offerIndex?: number;
  offerCount?: number;
  unit: string;
  periodicity: string;
  detail: string;
  source: DataSource;
  lastUpdated: string;
  isOutlier?: boolean;
  dataQuality?: "valid" | "missing" | "atypical" | "unavailable" | "illustrative";
};

export type SnapshotMeta = {
  source: DataSource;
  sourceLabel: string;
  fetchedAt: string;
  participantsCount: number | null;
  endpointsDiscovered?: number;
  endpointsSucceeded?: number;
  endpointsFailed?: number;
  persistedEndpoints?: number;
  failedEndpoints?: number;
  coverageByInstitutionCategory?: Record<string, { discovered: number; persisted: number; failed: number }>;
  coverageMatrix?: CoverageMatrixEntry[];
  snapshotBytes?: number;
};

export type ClientClaim = {
  institution: string;
  segment: Segment;
  category: ProductCategory;
  metricKey: string;
  value: number;
  unit: string;
  base: string;
  periodicity: string;
  indexer?: string | null;
  graceMonths?: number;
  limit?: number;
};
export type ClaimVerdict = "dentro_do_publico" | "melhor_que_o_publico" | "pior_que_o_publico" | "nao_verificavel";
export type ClientClaimResult = { verdict: ClaimVerdict; reasons: string[]; publicRange: { min: number; max: number } | null; sofisaValue: number | null };

export function checkClientClaim(claim: ClientClaim, offers: FinanceProduct[]): ClientClaimResult {
  const reasons: string[] = [];
  const matches = offers.filter(offer => offer.institution === claim.institution && offer.segment === claim.segment && offer.category === claim.category && offer.metricKey === claim.metricKey && offer.unit === claim.unit && offer.base === claim.base && offer.periodicity === claim.periodicity && (claim.indexer == null || offer.indexer === claim.indexer));
  const comparable = matches.filter(offer => offer.comparable && offer.rateMin !== null && offer.rateMax !== null);
  const sofisa = offers.find(offer => offer.isSofisa && offer.comparable && offer.metricKey === claim.metricKey && offer.category === claim.category && offer.segment === claim.segment && offer.unit === claim.unit && offer.base === claim.base && offer.periodicity === claim.periodicity && (claim.indexer == null || offer.indexer === claim.indexer));
  if (!matches.length) reasons.push("sem dado público confirmado para a mesma categoria, segmento e métrica");
  if (matches.some(offer => offer.dataState !== "confirmado")) reasons.push("o dado público está parcial, desatualizado ou ilustrativo");
  if (matches.some(offer => !offer.comparable)) reasons.push("unidade, base, periodicidade, segmento ou indexador não permitem comparação");
  if (!comparable.length) return { verdict: "nao_verificavel", reasons, publicRange: null, sofisaValue: sofisa?.rateAvg ?? null };
  const min = Math.min(...comparable.map(offer => offer.rateMin as number));
  const max = Math.max(...comparable.map(offer => offer.rateMax as number));
  const remuneration = claim.category === "investimento";
  const favorable = remuneration ? claim.value > max : claim.value < min;
  const unfavorable = remuneration ? claim.value < min : claim.value > max;
  return { verdict: claim.value >= min && claim.value <= max ? "dentro_do_publico" : favorable ? "melhor_que_o_publico" : unfavorable ? "pior_que_o_publico" : "nao_verificavel", reasons, publicRange: { min, max }, sofisaValue: sofisa?.rateAvg ?? null };
}

export type Institution = {
  code: string;
  name: string;
  shortName: string;
  color: string;
  isSofisa: boolean;
};

export const institutions: readonly Institution[] = [
  { code: "sofisa", name: "Banco Sofisa", shortName: "Sofisa", color: "#D7F06B", isSofisa: true },
  { code: "itau", name: "Itaú Unibanco", shortName: "Itaú", color: "#F39C35", isSofisa: false },
  { code: "nubank", name: "Nubank", shortName: "Nubank", color: "#8B5CF6", isSofisa: false },
  { code: "bradesco", name: "Bradesco", shortName: "Bradesco", color: "#E11D48", isSofisa: false },
  { code: "inter", name: "Banco Inter", shortName: "Inter", color: "#F97316", isSofisa: false },
  { code: "btg", name: "BTG Pactual", shortName: "BTG", color: "#0EA5E9", isSofisa: false },
  { code: "bb", name: "Banco do Brasil", shortName: "BB", color: "#EAB308", isSofisa: false },
  { code: "santander", name: "Santander", shortName: "Santander", color: "#EF4444", isSofisa: false },
  { code: "c6", name: "C6 Bank", shortName: "C6", color: "#111827", isSofisa: false },
  { code: "xp", name: "XP Investimentos", shortName: "XP", color: "#111827", isSofisa: false },
  { code: "caixa", name: "Caixa Econômica", shortName: "Caixa", color: "#2563EB", isSofisa: false },
];

export function getInstitution(code: string, fallbackName?: string): Institution | undefined {
  const known = institutions.find(institution => institution.code === code);
  if (known) return known;
  if (!fallbackName) return undefined;
  const name = fallbackName.trim() || code;
  return {
    code,
    name,
    shortName: name.length > 18 ? `${name.slice(0, 18)}…` : name,
    color: "#64748B",
    isSofisa: false,
  };
}

export function getVerticalLabel(vertical: Vertical) {
  return vertical === "conta" ? "Conta / Cartões" : "Investimentos";
}

export function getPhaseLabel(vertical: Vertical) {
  return vertical === "conta" ? "Fase 1 · Dados bancários" : "Fase 4A · Dados de investimentos";
}

export function commercialLabelForFamily(family: string, fallbackCategory?: ProductCategory) {
  const normalized = family.toLowerCase();
  const modality = normalized.includes("business")
    ? "Pessoa jurídica"
    : normalized.includes("personal")
      ? "Pessoa física"
      : normalized.includes("investments")
        ? "Investimentos"
        : "";
  const labels: Array<[RegExp, string]> = [
    [/accounts/, "Conta"], [/creditcards|credit-cards/, "Cartão"], [/unarranged/, "Cheque especial"],
    [/financings/, "Financiamento"], [/loans/, "Empréstimo"], [/bank-fixed-incomes/, "Renda fixa bancária"],
    [/credit-fixed-incomes/, "Renda fixa de crédito"], [/treasure-titles/, "Tesouro"], [/variable-incomes/, "Renda variável"],
    [/funds/, "Fundos de investimento"], [/pension/, "Previdência"], [/insurance/, "Seguros"], [/exchange/, "Câmbio"],
    [/acquiring/, "Adquirência"], [/invoicefinancing/, "Antecipação de recebíveis"], [/capitalization/, "Capitalização"], [/coe/, "COE"],
  ];
  const base = labels.find(([pattern]) => pattern.test(normalized))?.[1] ?? fallbackCategory ?? "Produto financeiro";
  return modality ? `${base} — ${modality}` : base;
}
