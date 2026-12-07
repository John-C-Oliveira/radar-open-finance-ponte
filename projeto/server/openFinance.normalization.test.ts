import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { normalizePayload } from "./openFinance";
import { validateOpenDataLoansPage } from "./openFinanceLoansOas";
import { checkClientClaim, type FinanceProduct } from "../shared/openFinance";

const fixtureDir = resolve(import.meta.dirname, "__fixtures__");
function fixture(name: string) {
  const wrapper = JSON.parse(readFileSync(resolve(fixtureDir, `${name}.json`), "utf8"));
  return { wrapper, payload: wrapper.payload };
}
function endpoint(family: string, institutionCode: string, organisationName: string) {
  return { institutionCode, organisationName, registrationNumber: null, organisationId: null, phase: family.includes("investments") ? "fase4a" as const : "fase1" as const, family, version: "v1", status: "Active", endpoint: `https://example.test/${family}` };
}

describe("normalização explícita por família com fixtures reais", () => {
  it("normaliza mensalidade de pacote por faixa e usa média ponderada quando os clientes fecham 100%", () => {
    const { payload } = fixture("accounts");
    const products = normalizePayload(payload, endpoint("opendata-accounts_personal-accounts", "santander", "Santander"), "2026-12-05T00:00:00.000Z");
    const packageRows = products.filter(product => product.metricLabel === "Mensalidade do pacote" && product.offerName?.includes("PADRONIZADO DE SERVICOS IV"));
    expect(packageRows.length).toBeGreaterThan(0);
    expect(packageRows[0].rateMin).toBe(0);
    expect(packageRows[0].rateMax).toBe(57.5);
    expect(packageRows[0].unit).toBe("R$");
    expect(packageRows[0].periodicity).toBe("mensal");
    expect(packageRows[0].dataState).toBe("parcial");
    expect(packageRows[0].comparable).toBe(false);
    expect(packageRows[0].valueMethod).toBe("not_applicable");
    const priorityFee = products.find(product => product.metricLabel === "Cheque administrativo");
    expect(priorityFee?.technical?.official?.jsonPath).toContain("fees.priorityServices");
    expect(priorityFee?.unit).toBe("R$");
  });

  it("mantém a faixa pré-fixada de cheque especial e não trata rate=0 como taxa", () => {
    const { payload } = fixture("loans");
    const products = normalizePayload(payload, endpoint("opendata-loans_personal-loans", "itau", "Itaú Unibanco"), "2026-12-05T00:00:00.000Z");
    const rates = products.filter(product => product.kind === "rate");
    const overdraft = rates.find(product => product.offerName?.includes("Empréstimo cheque especial"));
    expect(overdraft).toBeDefined();
    expect(overdraft?.rateMin).toBeCloseTo(0.28, 2);
    expect(overdraft?.rateMax).toBeCloseTo(15.69, 2);
    expect(overdraft?.indexerMultiplier).toBe(0);
    expect(overdraft?.base).toBe("taxa efetiva");
    expect(overdraft?.periodicity).toBe("referência mensal; incidência não especificada");
    expect(overdraft?.technical?.official?.jsonPath).toContain("applications[].indexer.rate");
    expect(overdraft?.technical?.official?.meaning).toContain("mediana da taxa efetiva");
    expect(overdraft?.tier).toBeNull();
    expect(overdraft?.tierCount).toBe(3);
    expect(overdraft?.dataState).toBe("parcial");
    expect(overdraft?.comparable).toBe(false);
    expect(overdraft?.coverageReason).toContain("OAS exige 4 faixas");
  });

  it("usa mediana efetiva por faixa e pondera apenas quando as quatro faixas OAS estão completas", () => {
    const payload = { data: [{ type: "EMPRESTIMO_PESSOAL", interestRates: [{ referentialRateIndexer: "PRE_FIXADO", rate: "0.000000", minimumRate: "0.015000", maximumRate: "0.045000", applications: [
      { interval: "1_FAIXA", indexer: { rate: "0.015000" }, customers: { rate: "0.250000" } },
      { interval: "2_FAIXA", indexer: { rate: "0.025000" }, customers: { rate: "0.250000" } },
      { interval: "3_FAIXA", indexer: { rate: "0.035000" }, customers: { rate: "0.250000" } },
      { interval: "4_FAIXA", indexer: { rate: "0.045000" }, customers: { rate: "0.250000" } },
    ] }] }] };
    const rate = normalizePayload(payload, endpoint("opendata-loans_personal-loans", "itau", "Itaú"), "2026-12-06T23:00:00-03:00").find(product => product.kind === "rate");
    expect(rate?.rateMin).toBeCloseTo(1.5, 2);
    expect(rate?.rateAvg).toBeCloseTo(3, 2);
    expect(rate?.rateMax).toBeCloseTo(4.5, 2);
    expect(rate?.valueMethod).toBe("weighted");
    expect(rate?.tierCount).toBe(4);
    expect(rate?.tier).toBeNull();
    expect(rate?.dataState).toBe("confirmado");
    expect(rate?.comparable).toBe(true);
  });

  it("não agrega faixas duplicadas nem distribuições de clientes cuja soma não fecha", () => {
    const application = (interval: string, rate: string, weight: string) => ({ interval, indexer: { rate }, customers: { rate: weight } });
    const makeGroup = (applications: unknown[]) => ({ referentialRateIndexer: "PRE_FIXADO", rate: "0.000000", minimumRate: "0.010000", maximumRate: "0.040000", applications });
    const duplicate = normalizePayload({ data: [{ type: "EMPRESTIMO_PESSOAL", interestRates: [makeGroup([
      application("1_FAIXA", "0.010000", "0.250000"), application("1_FAIXA", "0.020000", "0.250000"),
      application("3_FAIXA", "0.030000", "0.250000"), application("4_FAIXA", "0.040000", "0.250000"),
    ])] }] }, endpoint("opendata-loans_personal-loans", "itau", "Itaú"), "2026-12-06T23:00:00-03:00").find(product => product.kind === "rate");
    expect(duplicate?.rateAvg).toBeNull();
    expect(duplicate?.valueMethod).toBe("not_applicable");
    expect(duplicate?.tierCount).toBe(3);
    expect(duplicate?.coverageReason).toContain("faixas distintas");

    const invalidWeights = normalizePayload({ data: [{ type: "EMPRESTIMO_PESSOAL", interestRates: [makeGroup([
      application("1_FAIXA", "0.010000", "0.100000"), application("2_FAIXA", "0.020000", "0.200000"),
      application("3_FAIXA", "0.030000", "0.300000"), application("4_FAIXA", "0.040000", "0.200000"),
    ])] }] }, endpoint("opendata-loans_personal-loans", "itau", "Itaú"), "2026-12-06T23:00:00-03:00").find(product => product.kind === "rate");
    expect(invalidWeights?.rateAvg).toBeNull();
    expect(invalidWeights?.valueMethod).toBe("not_applicable");
    expect(invalidWeights?.comparable).toBe(false);
  });

  it("rejeita array plano sem envelope OAS e não trunca silenciosamente registros válidos", () => {
    const row = { type: "EMPRESTIMO_PESSOAL", fees: { services: [{ name: "TARIFA", code: "TARIFA", chargingTriggerInfo: "", prices: [{ interval: "1_FAIXA", value: "0.00", currency: "BRL", customers: { rate: "1.000000" } }], minimum: { value: "0.00", currency: "BRL" }, maximum: { value: "0.00", currency: "BRL" } }] } };
    const target = endpoint("opendata-loans_personal-loans", "itau", "Itaú");
    expect(normalizePayload([row], target, "2026-12-06T23:00:00-03:00")).toHaveLength(0);
    const products = normalizePayload({ data: Array.from({ length: 260 }, () => row) }, target, "2026-12-06T23:00:00-03:00");
    expect(products.length).toBe(260);
  });

  it("valida e normaliza as cinco páginas públicas reais do Banco do Brasil", () => {
    const capture = JSON.parse(readFileSync(resolve(fixtureDir, "bb-personal-loans-pages.json"), "utf8")) as { capturedAt: string; pages: Array<Record<string, unknown>> };
    expect(capture.pages).toHaveLength(5);
    expect(capture.pages.flatMap(page => validateOpenDataLoansPage(page, "opendata-loans_personal-loans"))).toEqual([]);
    const data = capture.pages.flatMap(page => page.data as unknown[]);
    const products = normalizePayload({ ...capture.pages[0], data }, endpoint("opendata-loans_personal-loans", "bb", "Banco do Brasil"), capture.capturedAt);
    const homeFee = products.find(product => product.kind === "fee" && product.offerName?.toLowerCase().includes("home equity"));
    expect(homeFee?.rateMin).toBe(810.33);
    expect(homeFee?.rateMax).toBe(1246.67);
    expect(homeFee?.unit).toBe("R$");
    expect(homeFee?.valueMethod).toBe("weighted");
    const homeRate = products.find(product => product.kind === "rate" && product.offerName?.toLowerCase().includes("home equity"));
    expect(homeRate?.rateMin).toBeCloseTo(1.56, 2);
    expect(homeRate?.rateMax).toBeCloseTo(1.73, 2);
    expect(homeRate?.rateAvg).toBeGreaterThan(1.56);
    expect(homeRate?.rateAvg).toBeLessThan(1.73);
    expect(homeRate?.valueMethod).toBe("weighted");
    const missingRates = products.filter(product => product.metricKey === "TAXA_EFETIVA_NAO_INFORMADA");
    expect(missingRates).toHaveLength(3);
    expect(missingRates.every(product => product.dataState === "sem_dado" && product.comparable === false && product.absenceReason === "taxa_nao_informada" && product.rateMin === null && product.rateMax === null)).toBe(true);

    const firstItem = capture.pages[0].data as Array<Record<string, unknown>>;
    const rateGroup = (firstItem[0].interestRates as Array<Record<string, unknown>>)[0];
    const invalidPage = { ...capture.pages[0], data: [{ ...firstItem[0], interestRates: [{ ...rateGroup, applications: (rateGroup.applications as unknown[]).slice(0, 3) }] }] };
    expect(validateOpenDataLoansPage(invalidPage, "opendata-loans_personal-loans")).toContain("data[0].interestRates[0].applications deve conter exatamente 4 faixas");
  });

  it("mantém multiplicador e componente prefixado pós-fixado separados da taxa efetiva média", () => {
    const payload = { data: [{ type: "EMPRESTIMO_CREDITO_PESSOAL_SEM_CONSIGNACAO", interestRates: [{ referentialRateIndexer: "FLUTUANTES_CDI", rate: "0.900000", minimumRate: "0.010000", maximumRate: "0.050000", applications: [
      { interval: "1_FAIXA", indexer: { rate: "0.001000" }, customers: { rate: "0.250000" } },
      { interval: "2_FAIXA", indexer: { rate: "0.002000" }, customers: { rate: "0.250000" } },
      { interval: "3_FAIXA", indexer: { rate: "0.003000" }, customers: { rate: "0.250000" } },
      { interval: "4_FAIXA", indexer: { rate: "0.004000" }, customers: { rate: "0.250000" } },
    ] }] }] };
    const rate = normalizePayload(payload, endpoint("opendata-loans_personal-loans", "itau", "Itaú"), "2026-12-06T23:00:00-03:00").find(product => product.kind === "rate");
    expect(rate?.rateAvg).toBeNull();
    expect(rate?.rateMin).toBe(1);
    expect(rate?.rateMax).toBe(5);
    expect(rate?.indexerMultiplier).toBe(0.9);
    expect(rate?.indexerComponentAvg).toBeCloseTo(0.25, 5);
    expect(rate?.base).toBe("taxa efetiva pós-fixada");
    expect(rate?.valueMethod).toBe("not_applicable");
    expect(rate?.dataState).toBe("parcial");
    expect(rate?.comparable).toBe(false);
    expect(rate?.technical?.official?.meaning).toContain("componente prefixada");
  });

  it("não inventa média de tarifa quando customers.rate não representa a distribuição completa", () => {
    const payload = { data: [{ type: "EMPRESTIMO_HOME_EQUITY", fees: { services: [{ name: "AVALIACAO_DE_IMOVEL", code: "AVALIAC_IMOVEL", chargingTriggerInfo: "CONTRATACAO", prices: [
      { interval: "1_FAIXA", value: "100.00", currency: "BRL", customers: { rate: "0.100000" } },
      { interval: "2_FAIXA", value: "200.00", currency: "BRL", customers: { rate: "0.200000" } },
      { interval: "3_FAIXA", value: "300.00", currency: "BRL", customers: { rate: "0.300000" } },
      { interval: "4_FAIXA", value: "400.00", currency: "BRL", customers: { rate: "0.100000" } },
    ], minimum: { value: "100.00", currency: "BRL" }, maximum: { value: "400.00", currency: "BRL" } }] } }] };
    const fee = normalizePayload(payload, endpoint("opendata-loans_personal-loans", "bb", "Banco do Brasil"), "2026-12-06T23:00:00-03:00").find(product => product.kind === "fee");
    expect(fee?.rateAvg).toBeNull();
    expect(fee?.rateMin).toBe(100);
    expect(fee?.rateMax).toBe(400);
    expect(fee?.valueMethod).toBe("not_applicable");
    expect(fee?.dataState).toBe("parcial");
    expect(fee?.comparable).toBe(false);
  });

  it("mapeia cartão, anuidade e juros sem usar operaçãoRate ou códigos como preço", () => {
    const { payload } = fixture("creditcards");
    const products = normalizePayload(payload, endpoint("opendata-creditcards_personal-credit-cards", "bb", "Banco do Brasil"), "2026-12-05T00:00:00.000Z");
    const annual = products.find(product => product.metricLabel === "Anuidade");
    expect(annual).toBeDefined();
    expect(annual?.rateMin).toBe(0);
    expect(annual?.rateMax).toBeCloseTo(238.92, 2);
    expect(annual?.periodicity).toBe("não informada");
    expect(annual?.technical?.official?.jsonPath).toContain("fees.services");
    expect(products.some(product => product.metricLabel === "Juros rotativo")).toBe(true);
    const revolving = products.find(product => product.metricLabel === "Juros rotativo");
    expect(revolving?.base).toBe("taxa efetiva");
    expect(revolving?.periodicity).toBe("referência mensal; incidência não especificada");
    const hyphenFamilyProducts = normalizePayload(payload, endpoint("opendata-credit-cards_personal-credit-cards", "bb", "Banco do Brasil"), "2026-12-05T00:00:00.000Z");
    expect(hyphenFamilyProducts.some(product => product.metricLabel === "Juros rotativo" && product.category === "cartao" && product.technical?.official?.jsonPath.includes("interest.rates"))).toBe(true);
    expect(products.every(product => product.technical?.sourcePath !== "operationRate" && !Object.prototype.hasOwnProperty.call(product, "sourceEndpoint"))).toBe(true);
  });

  it("separa taxa efetiva, multiplicador e componente prefixada em cartão pós-fixado", () => {
    const payload = { data: [{ name: "Cartão pós-fixado", interest: { rates: [{ referentialRateIndexer: "FLUTUANTES_CDI", rate: "0.900000", minimumRate: "0.010000", maximumRate: "0.050000", applications: [
      { interval: "1_FAIXA", indexer: { rate: "0.001000" }, customers: { rate: "0.250000" } },
      { interval: "2_FAIXA", indexer: { rate: "0.002000" }, customers: { rate: "0.250000" } },
      { interval: "3_FAIXA", indexer: { rate: "0.003000" }, customers: { rate: "0.250000" } },
      { interval: "4_FAIXA", indexer: { rate: "0.004000" }, customers: { rate: "0.250000" } },
    ] }] } }] };
    const rate = normalizePayload(payload, endpoint("opendata-creditcards_personal-credit-cards", "bb", "Banco do Brasil"), "2026-12-06T23:00:00-03:00").find(product => product.kind === "rate");
    expect(rate?.rateAvg).toBeNull();
    expect(rate?.rateMin).toBe(1);
    expect(rate?.rateMax).toBe(5);
    expect(rate?.indexerMultiplier).toBe(0.9);
    expect(rate?.indexerComponentAvg).toBeCloseTo(0.25, 5);
    expect(rate?.base).toBe("taxa efetiva pós-fixada");
    expect(rate?.comparable).toBe(false);
    expect(rate?.technical?.official?.jsonPath).toContain("interest.rates");
  });

  it("preserva wire values de renda fixa sem presumir escala, moeda ou periodicidade", () => {
    const { payload } = fixture("bank-fixed-incomes");
    const products = normalizePayload(payload, endpoint("opendata-investments_bank-fixed-incomes", "xp", "XP Investimentos"), "2026-12-05T00:00:00.000Z");
    const remuneration = products.find(product => product.kind === "rate");
    expect(remuneration).toBeDefined();
    expect(remuneration?.indexer).toBe("IPCA");
    expect(remuneration?.rateMin).toBeCloseTo(0.068, 3);
    expect(remuneration?.rateMax).toBeCloseTo(0.07, 3);
    expect(remuneration?.rateAvg).toBeNull();
    expect(remuneration?.unit).toBe("—");
    expect(remuneration?.base).toContain("IPCA + cupom");
    expect(remuneration?.periodicity).toBe("não informada");
    expect(remuneration?.technical?.official?.jsonPath).toContain("issueRemunerationRate.prices[].value");
    expect(products.some(product => product.kind === "amount")).toBe(false);
    expect(remuneration?.comparable).toBe(false);
    expect(products.every(product => product.indexerMultiplier !== 1 || product.base !== "%" )).toBe(true);
  });

  it("normaliza fundos como catálogo e encargos, nunca como rentabilidade", () => {
    const { payload } = fixture("funds");
    const products = normalizePayload(payload, endpoint("opendata-investments_funds", "bb", "Banco do Brasil"), "2026-12-05T00:00:00.000Z");
    const adminFee = products.find(product => product.metricLabel === "Taxa máxima de administração");
    const minimum = products.find(product => product.metricLabel === "Aplicação mínima");
    expect(adminFee?.offerName).toContain("BB Renda Fixa");
    expect(adminFee?.kind).toBe("fee");
    expect(adminFee?.unit).toBe("%");
    expect(adminFee?.rateAvg).toBeCloseTo(1.75, 4);
    expect(adminFee?.comparable).toBe(false);
    expect(products.some(product => product.kind === "rate")).toBe(false);
    expect(minimum?.kind).toBe("amount");
    expect(minimum?.unit).toBe("R$");
    expect(minimum?.amountMin).toBe(0.01);
  });

  it("mantém fees de Tesouro como encargos sem inferir percentual ou usar operationRate como peso", () => {
    const { payload } = fixture("treasure-titles");
    const products = normalizePayload(payload, endpoint("opendata-investments_treasure-titles", "xp", "XP Investimentos"), "2026-12-05T00:00:00.000Z");
    const custody = products.find(product => product.metricLabel === "Encargo de custódia");
    const loading = products.find(product => product.metricLabel === "Taxa de carregamento");
    expect(custody?.kind).toBe("fee");
    expect(loading?.kind).toBe("fee");
    expect(loading?.unit).toBe("—");
    expect(loading?.rateAvg).toBeNull();
    expect(loading?.rateMin).toBe(0.0004);
    expect(loading?.rateMax).toBe(0.1394);
    expect(loading?.valueMethod).toBe("not_applicable");
    expect(loading?.comparable).toBe(false);
    expect(products.some(product => product.metricLabel === "Remuneração")).toBe(false);
  });

  it("não cria dado a partir de campos genéricos proibidos", () => {
    expect(normalizePayload({ data: [{ customers: { rate: 0.5 }, operationRate: 2, code: "X", name: "X", value: 5 }] }, endpoint("opendata-accounts_personal-accounts", "sofisa", "Banco Sofisa"), "2026-12-05T00:00:00.000Z")).toHaveLength(0);
  });

  it("deriva PF/PJ da família e separa empréstimo de cheque especial", () => {
    const payload = { data: [{ name: "Oferta empresarial com nome pessoal", interestRates: [{ minimumRate: 0.1, maximumRate: 0.2, applications: [{ indexer: { rate: 0.15 }, customers: { rate: 1 } }] }] }] };
    const personal = normalizePayload(payload, endpoint("opendata-loans_personal-loans", "itau", "Itaú"), "2026-12-06T00:00:00.000Z");
    const business = normalizePayload(payload, endpoint("opendata-loans_business-loans", "itau", "Itaú"), "2026-12-06T00:00:00.000Z");
    expect(personal[0]?.segment).toBe("PF");
    expect(business[0]?.segment).toBe("PJ");
    expect(personal[0]?.category).toBe("emprestimo");
    const overdraft = normalizePayload(payload, endpoint("opendata-unarranged_personal-unarranged-account-overdraft", "itau", "Itaú"), "2026-12-06T00:00:00.000Z");
    expect(overdraft[0]?.category).toBe("cheque_especial");
  });

  it("marca base não confirmada como não comparável e não cria perfil ilustrativo", () => {
    const rows = normalizePayload({ data: [{ interestRates: [{ applications: [{ indexer: { rate: 0.1 }, customers: { rate: 1 } }] }] }] }, endpoint("opendata-loans_personal-loans", "itau", "Itaú"), "2026-12-06T00:00:00.000Z");
    expect(rows[0]?.dataState).not.toBe("confirmado");
    expect(rows[0]?.comparable).toBe(false);
    const sharedTypes = readFileSync(resolve(import.meta.dirname, "../shared/openFinance.ts"), "utf8");
    expect(sharedTypes).not.toContain(["account", "Profiles"].join(""));
    expect(sharedTypes).not.toContain(["getFallback", "Products"].join(""));
  });

  it("propaga a coleta parcial para todas as linhas do endpoint", () => {
    const partialEndpoint = { ...endpoint("opendata-accounts_personal-accounts", "itau", "Itaú"), partial: true, coverageReason: "páginas buscadas < totalPages", recordsCollected: 1, totalRecords: 3 };
    const rows = normalizePayload(fixture("accounts").payload, partialEndpoint, "2026-12-06T00:00:00.000Z");
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every(row => row.dataState === "parcial" && row.comparable === false)).toBe(true);
  });

  it("confere alegações sem converter unidade ou misturar segmento", () => {
    const offer = (overrides: Partial<FinanceProduct> = {}): FinanceProduct => ({ id: "x", institution: "Itaú", institutionCode: "itau", isSofisa: false, vertical: "conta", category: "emprestimo", product: "Empréstimo", metricKey: "JUROS", segment: "PF", dataState: "confirmado", comparable: true, rateMin: 4, rateAvg: 5, rateMax: 6, unit: "%", base: "%", periodicity: "a.m.", detail: "", source: "public-directory", lastUpdated: new Date().toISOString(), kind: "rate", ...overrides });
    const base = offer();
    const claim = { institution: "Itaú", segment: "PF" as const, category: "emprestimo" as const, metricKey: "JUROS", value: 5, unit: "%", base: "%", periodicity: "a.m." };
    expect(checkClientClaim(claim, [base]).verdict).toBe("dentro_do_publico");
    expect(checkClientClaim({ ...claim, value: 3 }, [base]).verdict).toBe("melhor_que_o_publico");
    expect(checkClientClaim({ ...claim, value: 8 }, [base]).verdict).toBe("pior_que_o_publico");
    expect(checkClientClaim({ ...claim, periodicity: "a.a." }, [base]).verdict).toBe("nao_verificavel");
    expect(checkClientClaim({ ...claim, segment: "PJ" }, [base]).verdict).toBe("nao_verificavel");
    expect(checkClientClaim({ ...claim, institution: "Banco sem linha" }, [base]).verdict).toBe("nao_verificavel");
  });
});
