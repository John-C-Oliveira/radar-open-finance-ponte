import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { normalizePayload } from "./openFinance";
import { checkClientClaim, getFallbackProducts, type FinanceProduct } from "../shared/openFinance";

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
    expect(packageRows[0].periodicity).toBe("mensal");
    expect(packageRows[0].valueMethod).toBe("median");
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
  });

  it("mapeia cartão, anuidade e juros sem usar operaçãoRate ou códigos como preço", () => {
    const { payload } = fixture("creditcards");
    const products = normalizePayload(payload, endpoint("opendata-creditcards_personal-credit-cards", "bb", "Banco do Brasil"), "2026-12-05T00:00:00.000Z");
    const annual = products.find(product => product.metricLabel === "Anuidade");
    expect(annual).toBeDefined();
    expect(annual?.rateMin).toBe(0);
    expect(annual?.rateMax).toBeCloseTo(238.92, 2);
    expect(products.some(product => product.metricLabel === "Juros rotativo")).toBe(true);
    expect(products.every(product => product.technical?.sourcePath !== "operationRate" && !Object.prototype.hasOwnProperty.call(product, "sourceEndpoint"))).toBe(true);
  });

  it("normaliza LCI com indexador e exclui faixas zeradas, preservando aplicação mínima", () => {
    const { payload } = fixture("bank-fixed-incomes");
    const products = normalizePayload(payload, endpoint("opendata-investments_bank-fixed-incomes", "xp", "XP Investimentos"), "2026-12-05T00:00:00.000Z");
    const remuneration = products.find(product => product.kind === "rate");
    expect(remuneration).toBeDefined();
    expect(remuneration?.indexer).toBe("IPCA");
    expect(remuneration?.rateMin).toBeCloseTo(6.8, 1);
    expect(remuneration?.rateMax).toBeCloseTo(7.0, 1);
    expect(products.some(product => product.kind === "amount")).toBe(true);
    expect(products.every(product => product.indexerMultiplier !== 1 || product.base !== "%" )).toBe(true);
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

  it("marca base não confirmada como não comparável e fallback como ilustrativo", () => {
    const rows = normalizePayload({ data: [{ interestRates: [{ applications: [{ indexer: { rate: 0.1 }, customers: { rate: 1 } }] }] }] }, endpoint("opendata-loans_personal-loans", "itau", "Itaú"), "2026-12-06T00:00:00.000Z");
    expect(rows[0]?.dataState).not.toBe("confirmado");
    expect(rows[0]?.comparable).toBe(false);
    expect(getFallbackProducts("conta").every(row => row.dataState === "ilustrativo" && row.comparable === false)).toBe(true);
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
