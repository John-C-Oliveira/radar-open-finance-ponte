import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { normalizePayload } from "./openFinance";

const fixtureDir = "/home/ubuntu/radar-open-finance-ponte/evidencias/rodada-03/amostras-payload";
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
    const annual = products.find(product => product.metricLabel === "ANUIDADE_DIFERENCIADA");
    expect(annual).toBeDefined();
    expect(annual?.rateMin).toBe(0);
    expect(annual?.rateMax).toBeCloseTo(238.92, 2);
    expect(products.some(product => product.metricLabel === "Juros rotativo")).toBe(true);
    expect(products.every(product => product.sourcePath !== "operationRate")).toBe(true);
  });

  it("normaliza LCI com indexador e exclui faixas zeradas, preservando aplicação mínima", () => {
    const { payload } = fixture("bank-fixed-incomes");
    const products = normalizePayload(payload, endpoint("opendata-investments_bank-fixed-incomes", "xp", "XP Investimentos"), "2026-12-05T00:00:00.000Z");
    const remuneration = products.find(product => product.kind === "rate");
    expect(remuneration).toBeDefined();
    expect(remuneration?.indexer).toBe("IPCA");
    expect(remuneration?.rateMin).toBeCloseTo(6.8, 1);
    expect(remuneration?.rateMax).toBeCloseTo(6.9, 1);
    expect(products.some(product => product.kind === "amount")).toBe(true);
    expect(products.every(product => product.indexerMultiplier !== 1 || product.base !== "%" )).toBe(true);
  });

  it("não cria dado a partir de campos genéricos proibidos", () => {
    expect(normalizePayload({ data: [{ customers: { rate: 0.5 }, operationRate: 2, code: "X", name: "X", value: 5 }] }, endpoint("opendata-accounts_personal-accounts", "sofisa", "Banco Sofisa"), "2026-12-05T00:00:00.000Z")).toHaveLength(0);
  });
});
