export type Vertical = "conta" | "investimentos";

export type ProductCategory =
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

export type DataSource = "fallback" | "public-directory";

export type FinanceProductKind = "fee" | "rate" | "amount";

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
  base?: string;
  indexer?: string | null;
  indexerMultiplier?: number | null;
  tierCount?: number;
  tier?: string | null;
  trigger?: string | null;
  valueMethod?: "weighted" | "median" | "direct" | "not_applicable";
  coverage?: "completo" | "parcial" | "unavailable";
  coverageReason?: string;
  termBucket?: string | null;
  graceBucket?: string | null;
  redemptionTerm?: string | null;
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
};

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

const accountProfiles: Record<string, { maintenance: number; annualCard: number; loanMin: number; loanAvg: number; loanMax: number; overdraft: number }> = {
  sofisa: { maintenance: 0, annualCard: 0, loanMin: 1.49, loanAvg: 2.19, loanMax: 4.99, overdraft: 7.49 },
  itau: { maintenance: 16.5, annualCard: 384, loanMin: 1.79, loanAvg: 3.1, loanMax: 7.45, overdraft: 8.2 },
  nubank: { maintenance: 0, annualCard: 0, loanMin: 1.95, loanAvg: 3.4, loanMax: 8.9, overdraft: 8.0 },
  bradesco: { maintenance: 27.5, annualCard: 468, loanMin: 1.89, loanAvg: 3.3, loanMax: 8.4, overdraft: 8.7 },
  inter: { maintenance: 0, annualCard: 0, loanMin: 1.69, loanAvg: 2.85, loanMax: 6.9, overdraft: 7.85 },
  btg: { maintenance: 0, annualCard: 240, loanMin: 1.59, loanAvg: 2.65, loanMax: 6.4, overdraft: 7.8 },
  bb: { maintenance: 15.5, annualCard: 324, loanMin: 1.72, loanAvg: 2.95, loanMax: 7.1, overdraft: 8.1 },
  santander: { maintenance: 26.5, annualCard: 420, loanMin: 1.84, loanAvg: 3.25, loanMax: 8.1, overdraft: 8.55 },
  c6: { maintenance: 0, annualCard: 0, loanMin: 1.65, loanAvg: 2.75, loanMax: 6.8, overdraft: 7.7 },
  xp: { maintenance: 0, annualCard: 180, loanMin: 1.7, loanAvg: 2.8, loanMax: 6.75, overdraft: 7.65 },
  caixa: { maintenance: 13.9, annualCard: 280, loanMin: 1.78, loanAvg: 3.05, loanMax: 7.2, overdraft: 8.0 },
};

const investmentProfiles: Record<string, { cdbMin: number; cdbAvg: number; cdbMax: number; lciMin: number; lciAvg: number; lciMax: number; fundFee: number; brokerage: number; coeFee: number | null }> = {
  sofisa: { cdbMin: 100, cdbAvg: 112, cdbMax: 120, lciMin: 90, lciAvg: 94, lciMax: 98, fundFee: 0.35, brokerage: 0, coeFee: 0.9 },
  itau: { cdbMin: 98, cdbAvg: 104, cdbMax: 112, lciMin: 88, lciAvg: 91, lciMax: 95, fundFee: 0.75, brokerage: 4.9, coeFee: 1.25 },
  nubank: { cdbMin: 100, cdbAvg: 105, cdbMax: 110, lciMin: 88, lciAvg: 90, lciMax: 94, fundFee: 0.5, brokerage: 0, coeFee: null },
  bradesco: { cdbMin: 96, cdbAvg: 103, cdbMax: 110, lciMin: 86, lciAvg: 90, lciMax: 94, fundFee: 0.85, brokerage: 4.5, coeFee: 1.4 },
  inter: { cdbMin: 100, cdbAvg: 108, cdbMax: 116, lciMin: 89, lciAvg: 93, lciMax: 97, fundFee: 0.45, brokerage: 0, coeFee: 0.95 },
  btg: { cdbMin: 99, cdbAvg: 109, cdbMax: 118, lciMin: 90, lciAvg: 94, lciMax: 98, fundFee: 0.38, brokerage: 0, coeFee: 0.85 },
  bb: { cdbMin: 95, cdbAvg: 102, cdbMax: 108, lciMin: 85, lciAvg: 89, lciMax: 93, fundFee: 0.9, brokerage: 4.8, coeFee: 1.3 },
  santander: { cdbMin: 97, cdbAvg: 104, cdbMax: 111, lciMin: 87, lciAvg: 91, lciMax: 95, fundFee: 0.8, brokerage: 4.7, coeFee: 1.35 },
  c6: { cdbMin: 99, cdbAvg: 107, cdbMax: 114, lciMin: 89, lciAvg: 92, lciMax: 96, fundFee: 0.48, brokerage: 0, coeFee: 1.0 },
  xp: { cdbMin: 98, cdbAvg: 108, cdbMax: 118, lciMin: 90, lciAvg: 95, lciMax: 99, fundFee: 0.42, brokerage: 0, coeFee: 0.82 },
  caixa: { cdbMin: 94, cdbAvg: 101, cdbMax: 107, lciMin: 85, lciAvg: 89, lciMax: 92, fundFee: 0.95, brokerage: 4.9, coeFee: 1.45 },
};

export function getFallbackProducts(vertical: Vertical): FinanceProduct[] {
  const date = new Date().toISOString();
  return institutions.flatMap((bank): FinanceProduct[] => {
    if (vertical === "conta") {
      const profile = accountProfiles[bank.code];
      return [
        { id: `${bank.code}-conta`, institution: bank.name, institutionCode: bank.code, isSofisa: bank.isSofisa, vertical, category: "Conta", kind: "fee", family: "fallback-accounts", modality: "PF", sourcePath: "fallback.profile.maintenance", product: "Conta — Pessoa física", rateMin: profile.maintenance, rateAvg: profile.maintenance, rateMax: profile.maintenance, unit: "R$", periodicity: "mensal", detail: profile.maintenance === 0 ? "Manutenção gratuita" : "Pacote essencial", source: "fallback", lastUpdated: date, dataQuality: "illustrative" },
        { id: `${bank.code}-cartao`, institution: bank.name, institutionCode: bank.code, isSofisa: bank.isSofisa, vertical, category: "Cartões", kind: "fee", family: "fallback-creditcards", modality: "PF", sourcePath: "fallback.profile.annualCard", product: "Cartão — Pessoa física", rateMin: profile.annualCard, rateAvg: profile.annualCard, rateMax: profile.annualCard, unit: "R$", periodicity: "anual", detail: profile.annualCard === 0 ? "Anuidade zero" : "Anuidade padrão", source: "fallback", lastUpdated: date, dataQuality: "illustrative" },
        { id: `${bank.code}-credito`, institution: bank.name, institutionCode: bank.code, isSofisa: bank.isSofisa, vertical, category: "Crédito", kind: "rate", family: "fallback-loans", modality: "PF", sourcePath: "fallback.profile.loanRate", product: "Crédito pessoal — Pessoa física", rateMin: profile.loanMin, rateAvg: profile.loanAvg, rateMax: profile.loanMax, unit: "%", periodicity: "a.m.", detail: "Taxa varia conforme perfil e prazo", source: "fallback", lastUpdated: date, dataQuality: "illustrative" },
        { id: `${bank.code}-cheque`, institution: bank.name, institutionCode: bank.code, isSofisa: bank.isSofisa, vertical, category: "Crédito", kind: "rate", family: "fallback-unarranged", modality: "PF", sourcePath: "fallback.profile.overdraftRate", product: "Cheque especial", rateMin: profile.overdraft, rateAvg: profile.overdraft, rateMax: profile.overdraft, unit: "%", periodicity: "a.m.", detail: "Limite sujeito à análise de crédito", source: "fallback", lastUpdated: date, dataQuality: "illustrative" },
      ];
    }

    const profile = investmentProfiles[bank.code];
    return [
      { id: `${bank.code}-cdb`, institution: bank.name, institutionCode: bank.code, isSofisa: bank.isSofisa, vertical, category: "Renda Fixa", kind: "rate", family: "fallback-bank-fixed-incomes", modality: "PF", sourcePath: "fallback.profile.cdb", product: "CDB pós-fixado", rateMin: profile.cdbMin, rateAvg: profile.cdbAvg, rateMax: profile.cdbMax, unit: "%", periodicity: "do CDI", detail: "Liquidez diária em ofertas selecionadas", source: "fallback", lastUpdated: date, dataQuality: "illustrative" },
      { id: `${bank.code}-lci`, institution: bank.name, institutionCode: bank.code, isSofisa: bank.isSofisa, vertical, category: "Renda Fixa", kind: "rate", family: "fallback-bank-fixed-incomes", modality: "PF", sourcePath: "fallback.profile.lci", product: "LCI / LCA", rateMin: profile.lciMin, rateAvg: profile.lciAvg, rateMax: profile.lciMax, unit: "%", periodicity: "do CDI", detail: "Isento de IR para pessoa física", source: "fallback", lastUpdated: date, dataQuality: "illustrative" },
      { id: `${bank.code}-fundos`, institution: bank.name, institutionCode: bank.code, isSofisa: bank.isSofisa, vertical, category: "Fundos", kind: "fee", family: "fallback-funds", modality: "PF", sourcePath: "fallback.profile.fundFee", product: "Fundo renda fixa", rateMin: profile.fundFee, rateAvg: profile.fundFee, rateMax: profile.fundFee, unit: "%", periodicity: "a.a.", detail: "Taxa de administração média da prateleira", source: "fallback", lastUpdated: date, dataQuality: "illustrative" },
      { id: `${bank.code}-acoes`, institution: bank.name, institutionCode: bank.code, isSofisa: bank.isSofisa, vertical, category: "Renda Variável", kind: "fee", family: "fallback-variable-incomes", modality: "PF", sourcePath: "fallback.profile.brokerage", product: "Ações & ETFs", rateMin: profile.brokerage, rateAvg: profile.brokerage, rateMax: profile.brokerage, unit: "R$", periodicity: "por ordem", detail: profile.brokerage === 0 ? "Corretagem zero" : "Tabela de corretagem padrão", source: "fallback", lastUpdated: date, dataQuality: "illustrative" },
      { id: `${bank.code}-coe`, institution: bank.name, institutionCode: bank.code, isSofisa: bank.isSofisa, vertical, category: "COE", kind: "fee", family: "fallback-coe", modality: "PF", sourcePath: "fallback.profile.coeFee", product: "COE", rateMin: profile.coeFee, rateAvg: profile.coeFee, rateMax: profile.coeFee, unit: "%", periodicity: "taxa de estruturação", detail: profile.coeFee == null ? "Não localizado na prateleira" : "Oferta sob demanda", source: "fallback", lastUpdated: date, dataQuality: profile.coeFee == null ? "missing" : "valid" },
    ];
  });
}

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
