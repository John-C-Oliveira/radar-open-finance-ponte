import { describe, expect, it } from "vitest";
import { pairProducts } from "../client/src/lib/financeView";
import type { FinanceProduct } from "../shared/openFinance";

function offer(institutionCode: string, overrides: Partial<FinanceProduct> = {}): FinanceProduct {
  return {
    id: `${institutionCode}-offer`,
    institution: institutionCode === "sofisa" ? "Banco Sofisa" : "Banco concorrente",
    institutionCode,
    isSofisa: institutionCode === "sofisa",
    vertical: "investimentos",
    category: "investimento",
    product: "CDB",
    offerName: "CDB · % do CDI",
    metricKey: "REMUNERACAO",
    segment: "nao_aplicavel",
    investmentType: "CDB",
    dataState: "confirmado",
    comparable: true,
    rateMin: 100,
    rateAvg: 105,
    rateMax: 110,
    unit: "%",
    base: "% do CDI",
    periodicity: "periodicidade não informada no OAS",
    detail: "CDB pós-fixado",
    source: "public-directory",
    lastUpdated: "2026-12-06T00:00:00.000Z",
    kind: "rate",
    dataQuality: "valid",
    liquidityBucket: "diaria",
    tier: null,
    tierCount: 4,
    ...overrides,
  };
}

describe("pareamento de condições comerciais", () => {
  it("combina somente ofertas compatíveis e consolida ofertas repetidas pela mediana", () => {
    const sofisa = [offer("sofisa", { id: "s1", rateAvg: 100 }), offer("sofisa", { id: "s2", rateAvg: 105 }), offer("sofisa", { id: "s3", rateAvg: 110 })];
    const competitor = [offer("itau", { rateAvg: 103 }), offer("itau", { id: "i2", rateAvg: 107 })];
    const rows = pairProducts(sofisa, competitor);
    expect(rows).toHaveLength(1);
    expect(rows[0].left.offerCount).toBe(3);
    expect(rows[0].left.rateAvg).toBe(105);
    expect(rows[0].right.offerCount).toBe(2);
    expect(rows[0].right.rateAvg).toBe(107);
  });

  it("não compara dados parciais, sem comparabilidade explícita ou com condição/unidade/faixa diferentes", () => {
    const sofisa = offer("sofisa");
    const mismatch: Partial<FinanceProduct>[] = [
      { dataState: "parcial" },
      { comparable: false },
      { unit: "R$" },
      { base: "IPCA + cupom" },
      { periodicity: "anual" },
      { indexer: "IPCA" },
      { tier: "1_FAIXA" },
      { tierCount: 1 },
      { termBucket: "1 ano" },
      { liquidityBucket: "no_vencimento" },
    ];
    for (const changes of mismatch) expect(pairProducts([sofisa], [offer("itau", changes)])).toHaveLength(0);
  });
});
