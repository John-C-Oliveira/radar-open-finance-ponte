import { describe, expect, it } from "vitest";
import { normalizePayload } from "./openFinance";

const endpoint = (family: string) => ({
  institutionCode: "sofisa",
  organisationName: "Banco Sofisa",
  registrationNumber: null,
  organisationId: null,
  phase: family.includes("investments") ? "fase4a" as const : "fase1" as const,
  family,
  version: "v1",
  status: "Active",
  endpoint: `https://example.test/${family}`,
});

describe("normalização explícita por tipo", () => {
  it("não coloca mínimo/máximo de operação em campos de taxa", () => {
    const [product] = normalizePayload({ data: [{ generalConditions: { minimumAmount: 100, maximumAmount: 5000 } }] }, endpoint("opendata-investments_bank-fixed-incomes"), "2026-12-05T00:00:00.000Z");
    expect(product.kind).toBe("amount");
    expect(product.rateMin).toBeNull();
    expect(product.rateAvg).toBeNull();
    expect(product.rateMax).toBeNull();
    expect(product.amountMin).toBe(100);
    expect(product.amountMax).toBe(5000);
  });

  it("ignora percentual sem campo semântico de taxa", () => {
    expect(normalizePayload({ data: [{ description: "Bônus", value: 5 }] }, endpoint("opendata-accounts_personal-accounts"), "2026-12-05T00:00:00.000Z")).toHaveLength(0);
  });

  it("sinaliza tarifa acima de R$ 2.000 como atípica", () => {
    const [product] = normalizePayload({ data: [{ fees: { services: [{ prices: [{ interval: "MONTH", value: 2501 }] }] } }] }, endpoint("opendata-accounts_personal-accounts"), "2026-12-05T00:00:00.000Z");
    expect(product.kind).toBe("fee");
    expect(product.dataQuality).toBe("atypical");
    expect(product.isOutlier).toBe(true);
  });

  it("usa o intervalo irmão da mesma oferta", () => {
    const [product] = normalizePayload({ data: [{ fees: { services: [{ prices: [{ interval: "MONTH", value: 12 }] }] } }] }, endpoint("opendata-accounts_personal-accounts"), "2026-12-05T00:00:00.000Z");
    expect(product.periodicity).toBe("mensal");
  });
});
