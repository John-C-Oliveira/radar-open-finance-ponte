import { commercialLabelForFamily, type FinanceProduct, type Institution } from "@shared/openFinance";

const institutionColors = ["#D7F06B", "#F39C35", "#8B5CF6", "#E11D48", "#F97316", "#0EA5E9", "#EAB308", "#EF4444", "#111827", "#2563EB", "#64748B"];

export function cn(...classes: Array<string | false | null | undefined>) { return classes.filter(Boolean).join(" "); }
export function normalizeSearchText(value: string) { return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); }
export function institutionsFromProducts(products: FinanceProduct[]): Institution[] {
  const byCode = new Map<string, Institution>();
  for (const product of products) if (!byCode.has(product.institutionCode)) byCode.set(product.institutionCode, { code: product.institutionCode, name: product.institution, shortName: product.institution.length > 18 ? `${product.institution.slice(0, 18)}…` : product.institution, color: product.isSofisa ? "#D7F06B" : institutionColors[byCode.size % institutionColors.length], isSofisa: product.isSofisa });
  return [...byCode.values()].sort((a, b) => Number(b.isSofisa) - Number(a.isSofisa) || a.name.localeCompare(b.name, "pt-BR"));
}
export function technicalFamily(product: FinanceProduct) { return product.technical?.family ?? product.family ?? product.detail.split(" · ")[0]?.toLowerCase() ?? ""; }
export function baseOffer(product: FinanceProduct) { return commercialLabelForFamily(product.technical?.family ?? product.family ?? "", product.category); }
export function commercialProductLabel(product: FinanceProduct) { const family = technicalFamily(product); return family ? (product.product.includes("—") || product.product.includes("Oferta") ? product.product : commercialLabelForFamily(family, product.category)) : product.product; }
export function exactProductUpdatedLabel(date?: string) { if (!date || new Date(date).getTime() <= 0) return "Data indisponível"; return `${new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(date))} · horário de Brasília`; }
export function exactUpdatedLabel(date?: string) { if (!date || new Date(date).getTime() <= 0) return "Aguardando primeira sincronização"; return `${new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(date))} · horário de Brasília`; }
export function formatUnit(product: FinanceProduct) { return product.unit === "—" ? "Sem unidade" : `${product.unit}${product.periodicity ? ` ${product.periodicity}` : ""}`; }
export function formatValue(value: number | null | undefined, unit: string) { if (value === null || value === undefined || Number.isNaN(value)) return "—"; if (unit === "R$") return value === 0 ? "Grátis" : value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 2 }); return value.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
export function formatRange(product: FinanceProduct) { if (product.kind === "amount") return `${formatValue(product.amountMin, "R$")} — ${formatValue(product.amountMax, "R$")}`; if (product.rateMin === null && product.rateMax === null) return "Não oferta"; return product.rateMin === product.rateMax ? formatValue(product.rateAvg, product.unit) : `${formatValue(product.rateMin, product.unit)} — ${formatValue(product.rateMax, product.unit)}`; }
export function commercialAvailabilityLabel(product: FinanceProduct) { if (product.rateAvg === null && product.kind !== "amount") return "Sem dado"; return product.source === "public-directory" ? `Dados públicos · atualizado em ${exactProductUpdatedLabel(product.lastUpdated)}` : `Dados de referência · atualizado em ${exactProductUpdatedLabel(product.lastUpdated)}`; }
export function annualizedCost(product?: FinanceProduct) { if (!product || product.kind !== "fee" || product.unit !== "R$" || product.rateAvg === null) return null; if (product.periodicity === "mensal") return product.rateAvg * 12; if (product.periodicity === "anual") return product.rateAvg; return null; }
export function updatedLabel(date?: string) { if (!date) return "aguardando sincronização"; const minutes = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 60000)); if (minutes < 1) return "agora mesmo"; if (minutes === 1) return "há 1 min"; if (minutes < 60) return `há ${minutes} min`; return `há ${Math.round(minutes / 60)}h`; }
export function comparableProduct(product: FinanceProduct) { return product.comparable === true && product.dataState === "confirmado" && product.rateAvg !== null && !["missing", "unavailable", "illustrative"].includes(product.dataQuality ?? ""); }
export function displayProducts(products: FinanceProduct[], includeAmounts: boolean) { return products.filter(product => includeAmounts || product.kind !== "amount"); }

function median(values: number[]) { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null; }
function aggregate(products: FinanceProduct[]): FinanceProduct {
  const first = products[0]; const rates = products.map(product => product.rateAvg).filter((value): value is number => value !== null); const mins = products.map(product => product.rateMin).filter((value): value is number => value !== null); const maxs = products.map(product => product.rateMax).filter((value): value is number => value !== null); const amountsMin = products.map(product => product.amountMin).filter((value): value is number => value !== null && value !== undefined); const amountsMax = products.map(product => product.amountMax).filter((value): value is number => value !== null && value !== undefined);
  return { ...first, product: baseOffer(first), rateMin: mins.length ? Math.min(...mins) : null, rateAvg: median(rates), rateMax: maxs.length ? Math.max(...maxs) : null, amountMin: amountsMin.length ? Math.min(...amountsMin) : null, amountMax: amountsMax.length ? Math.max(...amountsMax) : null, offerIndex: first.offerIndex, offerCount: products.length };
}
export type ComparisonRow = { left: FinanceProduct; right: FinanceProduct };
export function pairProducts(leftProducts: FinanceProduct[], rightProducts: FinanceProduct[]): ComparisonRow[] {
  const groups = new Map<string, { left: FinanceProduct[]; right: FinanceProduct[] }>();
  const add = (side: "left" | "right", product: FinanceProduct) => { if (!comparableProduct(product)) return; const productType = product.category === "emprestimo" || product.category === "financiamento" ? product.offerName ?? "" : ""; const key = [product.category, product.modality ?? "", product.segment ?? "", product.metricKey ?? product.metricLabel ?? "", product.kind ?? "fee", product.unit, product.base ?? "", product.periodicity, product.indexer ?? "", product.indexerMultiplier ?? "", product.investmentType ?? "", productType, product.tier ?? "", product.tierCount ?? "", product.termBucket ?? "", product.graceBucket ?? "", product.redemptionTerm ?? "", product.liquidityBucket ?? ""].join("|"); const group = groups.get(key) ?? { left: [], right: [] }; group[side].push(product); groups.set(key, group); };
  leftProducts.forEach(product => add("left", product)); rightProducts.forEach(product => add("right", product));
  return [...groups.values()].filter(group => group.left.length && group.right.length).map(group => ({ left: aggregate(group.left), right: aggregate(group.right) }));
}
export function hasRateRows(products: FinanceProduct[]) { return products.some(product => product.kind === "rate" && comparableProduct(product)); }
