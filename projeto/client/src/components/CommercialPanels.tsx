import { useMemo, useState } from "react";
import { BarChart3, ChevronDown, Database } from "lucide-react";
import { checkClientClaim, type ClientClaim, type CoverageMatrixEntry, type FinanceProduct, type ProductCategory, type Segment } from "@shared/openFinance";
import { cn, formatValue } from "@/lib/financeView";

const categoryLabels: Record<string, string> = { conta: "Contas", cartao: "Cartões", cheque_especial: "Cheque especial", emprestimo: "Empréstimos", financiamento: "Financiamentos", tarifa_avulsa: "Tarifas", investimento: "Investimentos" };
const metricLabels: Record<string, string> = { ANUIDADE: "Anuidade", PACOTE_MENSALIDADE: "Mensalidade do pacote", JUROS_ROTATIVO: "Juros do cartão", JUROS_PARCELADO: "Juros parcelado", APLICA_O_M_NIMA: "Aplicação mínima", REMUNERACAO: "Remuneração", "OUTRO:PRE_FIXADO": "Taxa de juros", "OUTRO:CDI": "Remuneração" };
function commercialCategory(category: string) { return categoryLabels[category] ?? category; }
export function commercialMetric(product: FinanceProduct) { return metricLabels[product.metricKey ?? ""] ?? product.metricLabel ?? product.product; }

export function ValueWithUnit({ product, compact = false }: { product: FinanceProduct; compact?: boolean }) {
  const comparable = product.comparable && product.rateAvg !== null && product.unit !== "—" && Boolean(product.periodicity);
  if (!comparable) return <div className="text-sm font-extrabold text-[#7b5045]">Não comparável <span className="block text-[10px] font-semibold text-[#9c7770]">{product.absenceReason ? product.absenceDetail ?? "Sem dado confirmado" : product.unit === "—" ? "unidade não confirmada" : `${product.base ?? "base não confirmada"} · ${product.periodicity || "periodicidade não informada"}`}</span>
    {product.rateMin !== null && product.rateMax !== null ? <span className="mt-1 block text-[10px] font-semibold text-[#526c59]">{product.kind === "fee" ? "Valor/limites do encargo publicados" : "Limites publicados"}: {formatValue(product.rateMin, product.unit)}–{formatValue(product.rateMax, product.unit)}{product.unit === "R$" ? "" : ` ${product.unit}`}</span> : null}
    {product.indexerComponentAvg !== null && product.indexerComponentAvg !== undefined ? <span className="mt-1 block text-[10px] font-semibold text-[#526c59]">Componente prefixado (média ponderada calculada): {formatValue(product.indexerComponentAvg, "%")}%; não é a taxa efetiva total.</span> : null}
    {product.indexerMultiplier !== null && product.indexerMultiplier !== undefined && product.indexerMultiplier > 0 ? <span className="mt-1 block text-[10px] font-semibold text-[#526c59]">Multiplicador informado: {(product.indexerMultiplier * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% do indexador {product.indexer}.</span> : null}
  </div>;
  return <div className={cn("font-black text-[#102236]", compact ? "text-base" : "text-2xl")}>
    {formatValue(product.rateAvg, product.unit)} <span className="inline-flex rounded-md bg-[#edf3e9] px-1.5 py-0.5 align-middle text-[10px] font-extrabold text-[#526c59]">{product.unit}{product.base ? ` · ${product.base}` : ""}</span>
    <span className="mt-1 block text-[10px] font-semibold text-[#82908b]">{product.periodicity}</span>
    {product.valueMethod === "weighted" && (product.tierCount ?? 0) > 1 ? <span className="mt-1 block text-[10px] font-semibold text-[#82908b]">Média ponderada das medianas por faixa publicada</span> : null}
  </div>;
}

export function DataStateBadge({ product }: { product: FinanceProduct }) {
  const state = product.dataState ?? (product.dataQuality === "illustrative" ? "ilustrativo" : product.rateAvg === null ? "sem_dado" : "confirmado");
  const labels: Record<string, string> = { confirmado: "Dado público confirmado", parcial: `Coleta parcial (${product.recordsCollected ?? 0} de ${product.totalRecords ?? "?"} registros)`, desatualizado: "Coletado há mais de 7 dias", ilustrativo: "Ilustrativo — não usar com clientes", sem_dado: product.absenceReason === "falha_coleta" ? `Falha na coleta${product.absenceDetail ? ` (${product.absenceDetail})` : ""}` : product.absenceReason === "taxa_nao_informada" ? "Taxa efetiva não informada" : product.absenceReason === "nao_publicado" ? "Banco não publicou" : product.absenceReason === "nao_aplicavel" ? "Não se aplica" : "Não coletado" };
  const styles: Record<string, string> = { confirmado: "bg-[#e7f5e9] text-[#176b3b]", parcial: "bg-[#fff4de] text-[#895c12]", desatualizado: "bg-[#fff4de] text-[#895c12]", ilustrativo: "bg-[#fef3c7] text-[#713f12]", sem_dado: "bg-[#f2f4f3] text-[#697a75]" };
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-extrabold", styles[state] ?? styles.sem_dado)} title={product.coverageReason}>{state === "confirmado" ? "✓" : state === "sem_dado" ? "—" : "!"} {labels[state]}</span>;
}

export function GuidedSelector({ products, segment, category, metric, bank, onChange }: { products: FinanceProduct[]; segment: Segment; category: string; metric: string; bank: string; onChange: (next: { segment?: Segment; category?: string; metric?: string; bank?: string }) => void }) {
  const categories = [...new Set(products.filter(p => (p.segment ?? "nao_informado") === segment && p.dataState !== "sem_dado").map(p => String(p.category)))];
  const metrics = [...new Set(products.filter(p => (p.segment ?? "nao_informado") === segment && String(p.category) === category).map(commercialMetric))];
  const banks = [...new Set(products.filter(p => (p.segment ?? "nao_informado") === segment && String(p.category) === category && commercialMetric(p) === metric && !p.isSofisa && p.dataState !== "sem_dado").map(p => p.institutionCode))];
  const select = (label: string, value: string, values: string[], key: "category" | "metric" | "bank", disabled = false) => <label className="block text-xs font-extrabold text-[#405a58]"><span className="mb-1 block text-[10px] uppercase tracking-[.12em] text-[#8b9c97]">{label}</span><select value={value} disabled={disabled} onChange={e => onChange({ [key]: e.target.value })} className="h-11 w-full rounded-xl border border-[#dce5df] bg-white px-3 text-sm font-bold outline-none focus:border-[#9bb64a] disabled:bg-[#f1f4f1]">{values.length ? values.map(v => <option key={v} value={v}>{key === "category" ? commercialCategory(v) : key === "bank" ? products.find(p => p.institutionCode === v)?.institution ?? v : v}</option>) : <option value="">Sem dados publicados</option>}</select></label>;
  return <section className="rounded-2xl border border-[#dce5df] bg-white p-4 shadow-sm"><div className="mb-4 flex items-center gap-2"><BarChart3 size={17} className="text-[#789b3e]" /><div><h2 className="text-sm font-black text-[#102236]">Escolha sua análise</h2><p className="text-xs text-[#81908b]">A seleção fica registrada no endereço para compartilhar.</p></div></div><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><label className="block text-xs font-extrabold text-[#405a58]"><span className="mb-1 block text-[10px] uppercase tracking-[.12em] text-[#8b9c97]">Segmento</span><select value={segment} onChange={e => onChange({ segment: e.target.value as Segment })} className="h-11 w-full rounded-xl border border-[#dce5df] bg-white px-3 text-sm font-bold outline-none focus:border-[#9bb64a]"><option value="PF">Pessoa física (PF)</option><option value="PJ">Pessoa jurídica (PJ)</option></select></label>{select("Categoria", category, categories, "category")}{select("Métrica", metric, metrics, "metric", !category || !metrics.length)}{select("Banco concorrente", bank, banks, "bank", !metric || !banks.length)}</div></section>;
}

export function CoveragePanel({ entries = [] }: { entries?: CoverageMatrixEntry[] }) {
  const [open, setOpen] = useState(false);
  return <section className="rounded-2xl border border-[#dce5df] bg-white shadow-sm"><button className="flex w-full items-center justify-between p-4 text-left" onClick={() => setOpen(v => !v)} aria-expanded={open}><span className="flex items-center gap-2 text-sm font-black text-[#102236]"><Database size={16} className="text-[#789b3e]" /> Dados e cobertura</span><ChevronDown size={17} className={cn("transition", open && "rotate-180")} /></button>{open ? <div className="border-t border-[#edf1ee] p-4"><p className="mb-3 text-xs text-[#71837e]">Matriz por instituição, categoria e segmento. Linhas sem dado não entram em comparação.</p><div className="max-h-64 overflow-auto"><table className="w-full text-left text-xs"><thead><tr className="text-[10px] uppercase tracking-wide text-[#8b9c97]"><th className="p-2">Banco</th><th className="p-2">Categoria</th><th className="p-2">Segmento</th><th className="p-2">Estado</th><th className="p-2">Motivo</th></tr></thead><tbody className="divide-y divide-[#edf1ee]">{entries.map((e, i) => <tr key={`${e.institutionCode}-${e.category}-${e.segment}-${i}`}><td className="p-2 font-bold">{e.institution}</td><td className="p-2">{e.category}</td><td className="p-2">{e.segment}</td><td className="p-2">{e.state}</td><td className="p-2 text-[#71837e]">{e.reason}</td></tr>)}</tbody></table></div></div> : null}</section>;
}

function median(values: number[]) { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null; }
function benchmarkKey(product: FinanceProduct, category: string) {
  const productType = category === "emprestimo" || category === "financiamento" ? product.offerName ?? "" : "";
  return [product.category, product.segment, product.metricKey ?? product.metricLabel, product.kind, product.unit, product.base, product.periodicity, product.indexer, product.indexerMultiplier, product.investmentType, productType, product.tier, product.tierCount, product.termBucket, product.graceBucket, product.redemptionTerm, product.liquidityBucket].join("|");
}

export function RankingMetrica({ products, metric, category, segment }: { products: FinanceProduct[]; metric: string; category: string; segment: Segment }) {
  const rows = useMemo(() => {
    const groups = new Map<string, FinanceProduct[]>();
    products.filter(p => (p.segment ?? "nao_informado") === segment && String(p.category) === category && commercialMetric(p) === metric && p.comparable && p.rateAvg !== null && p.kind !== "amount").forEach(product => {
      const key = benchmarkKey(product, category);
      groups.set(key, [...(groups.get(key) ?? []), product]);
    });
    const bestGroup = [...groups.values()].sort((a, b) => {
      const bankCount = (group: FinanceProduct[]) => new Set(group.map(product => product.institutionCode)).size;
      return bankCount(b) - bankCount(a) || Number(b.some(product => product.isSofisa)) - Number(a.some(product => product.isSofisa));
    })[0] ?? [];
    const byBank = new Map<string, FinanceProduct[]>();
    for (const product of bestGroup) byBank.set(product.institutionCode, [...(byBank.get(product.institutionCode) ?? []), product]);
    return [...byBank.values()].map(offers => {
      const first = offers[0];
      const averages = offers.map(product => product.rateAvg as number);
      const minima = offers.map(product => product.rateMin).filter((value): value is number => value !== null);
      const maxima = offers.map(product => product.rateMax).filter((value): value is number => value !== null);
      return { ...first, rateAvg: median(averages), rateMin: minima.length ? Math.min(...minima) : null, rateMax: maxima.length ? Math.max(...maxima) : null, offerCount: offers.length };
    }).sort((a, b) => category === "investimento" ? (b.rateAvg ?? 0) - (a.rateAvg ?? 0) : (a.rateAvg ?? 0) - (b.rateAvg ?? 0));
  }, [products, metric, category, segment]);
  if (!metric) return null;
  if (!rows.length) return <div className="rounded-2xl border border-[#dce5df] bg-white p-5 text-sm text-[#71837e]">Não há linhas com unidade, base, periodicidade e condições confirmadas para esta métrica. Consulte “Dados e cobertura” para os estados de coleta.</div>;
  const max = Math.max(...rows.map(r => Math.abs(r.rateAvg ?? 0)), 1);
  const sofisaRank = rows.findIndex(product => product.isSofisa) + 1;
  return <section className="rounded-2xl border border-[#dce5df] bg-white p-5 shadow-sm"><div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-sm font-black text-[#102236]">Ranking da métrica</h2><span className="text-right text-[10px] font-bold text-[#81908b]">{sofisaRank ? `Sofisa: ${sofisaRank}º de ${rows.length} bancos` : "Sofisa sem dado comparável neste grupo"}</span></div><div className="space-y-3">{rows.map((p, index) => <div key={p.id} className="flex items-center gap-3"><span className="w-28 truncate text-xs font-bold">{p.institution}</span><div className="h-7 flex-1 overflow-hidden rounded-lg bg-[#f0f4ef]"><div className={cn("flex h-full items-center rounded-lg px-2 text-[10px] font-black", p.isSofisa ? "bg-[#d7f06b] text-[#102236]" : "bg-[#b9c9bd] text-[#30463f]")} style={{ width: `${Math.max(8, Math.abs(p.rateAvg ?? 0) / max * 100)}%` }}>{index + 1}. {formatValue(p.rateAvg, p.unit)} {p.unit}</div></div></div>)}</div><p className="mt-4 text-[10px] text-[#8b9c97]">{category === "investimento" ? "Maior remuneração primeiro." : "Menor custo/taxa primeiro."} Cada instituição aparece uma vez, pela mediana de ofertas com condições compatíveis. Bancos sem linha comparável não entram.</p>{rows.length < 3 ? <p className="mt-2 text-[10px] font-bold text-[#895c12]">Amostra reduzida: há menos de três instituições comparáveis.</p> : null}</section>;
}
