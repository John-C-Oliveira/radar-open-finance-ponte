import { Info, Landmark, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { type FinanceProduct, type Vertical } from "@shared/openFinance";
import { annualizedCost, baseOffer, cn, comparableProduct, exactProductUpdatedLabel, formatUnit, formatValue, institutionsFromProducts, normalizeSearchText, pairProducts, type ComparisonRow } from "@/lib/financeView";

export function MiniBars({ products, isLoading = false }: { products: FinanceProduct[]; vertical: Vertical; isLoading?: boolean }) {
  const valid = products.filter(product => (product.kind === "fee" || product.kind === "rate") && comparableProduct(product) && product.dataQuality === "valid");
  const categories = [...new Set(valid.map(product => product.category))];
  const defaultCategory = categories.find(category => new Set(valid.filter(product => product.category === category).map(product => product.institutionCode)).size >= 3) ?? categories[0] ?? "";
  const [selected, setSelected] = useState<string | null>(null);
  const category = selected && categories.some(item => item === selected) ? selected : defaultCategory;
  const rows = valid.filter(product => product.category === category);
  const anchor = rows[0];
  const metricKey = anchor?.metricKey ?? anchor?.metricLabel ?? "";
  const termsKey = (product: FinanceProduct) => [product.metricKey ?? product.metricLabel ?? "", product.kind ?? "fee", product.unit, product.base ?? "", product.periodicity, product.indexer ?? "", product.indexerMultiplier ?? "", product.investmentType ?? "", product.category === "emprestimo" || product.category === "financiamento" ? product.offerName ?? "" : "", product.tier ?? "", product.tierCount ?? "", product.termBucket ?? "", product.graceBucket ?? "", product.redemptionTerm ?? "", product.liquidityBucket ?? ""].join("|");
  const metricRows = anchor ? rows.filter(product => termsKey(product) === termsKey(anchor)) : [];
  const unit = [...new Set(metricRows.map(product => product.unit))][0] ?? "";
  const banks = institutionsFromProducts(metricRows.filter(product => product.unit === unit)).slice(0, 7);
  const medians = banks.map(bank => { const values = metricRows.filter(product => product.institutionCode === bank.code && product.unit === unit).map(product => product.rateAvg as number).sort((a, b) => a - b); return { bank, value: values.length ? values[Math.floor(values.length / 2)] : null }; });
  const max = Math.max(...medians.map(item => item.value ?? 0), 0);
  if (isLoading) return <div className="mt-5 h-44 animate-pulse rounded-xl border border-[#e3ebe4] bg-[#edf2ed]" aria-label="Carregando gráfico" />;
  return <div className="mt-5 rounded-xl border border-[#e3ebe4] bg-[#fbfdfb] p-3"><div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#58706c]"><span>{category || "Sem categoria"} · {metricKey || "Métrica"} · {unit || "Sem unidade"} · mediana por instituição</span><select aria-label="Selecionar categoria do gráfico" value={category} onChange={event => setSelected(event.target.value)} className="rounded border border-[#dce5df] bg-white px-2 py-1 text-[10px]">{categories.map(item => <option key={item}>{item}</option>)}</select></div><div className="flex h-36 items-end gap-3 overflow-visible px-2 pt-5">{medians.map(({ bank, value }) => <div key={bank.code} className="flex min-w-0 flex-1 flex-col items-center gap-2"><div className="relative flex h-28 w-full items-end justify-center rounded-t-lg bg-[#edf2ed]" title={value === null ? `${bank.name}: Sem dado` : `${bank.name}: ${value}`}><span className="absolute -top-5 text-[10px] font-extrabold tabular-nums text-[#405a58]">{value === null ? "Sem dado" : value.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}</span>{value !== null ? <div className={bank.isSofisa ? "w-3/5 rounded-t-md bg-[#102236]" : "w-3/5 rounded-t-md bg-[#9cb7af]"} style={{ height: `${Math.max(4, max ? value / max * 100 : 4)}%` }} /> : null}</div><span title={bank.name} className="max-w-full truncate text-[9px] font-bold uppercase tracking-wide">{bank.shortName}</span></div>)}</div></div>;
}

function ComparisonValue({ current, other, returnMode }: { current?: FinanceProduct; other?: FinanceProduct; returnMode: boolean }) {
  if (!current || (current.rateAvg === null && current.kind !== "amount")) return <span className="text-sm font-semibold text-[#8c9998]">Sem dado</span>;
  const neutral = current.kind === "amount" || current.dataQuality === "atypical" || other?.dataQuality === "atypical" || current.kind !== other?.kind || current.base === "não confirmada" || other?.base === "não confirmada" || current.base !== other?.base || current.periodicity !== other?.periodicity || current.indexer !== other?.indexer || current.investmentType !== other?.investmentType || current.termBucket !== other?.termBucket || current.graceBucket !== other?.graceBucket || current.redemptionTerm !== other?.redemptionTerm;
  const value = current.kind === "amount" ? `${formatValue(current.amountMin, "R$")} — ${formatValue(current.amountMax, "R$")}` : formatValue(current.rateAvg, current.unit);
  if (neutral || !other || other.rateAvg === null) return <span className="inline-flex items-center gap-1 rounded-lg bg-[#eef1f0] px-2 py-1 text-sm font-extrabold tabular-nums text-[#687775]">{value} {current.kind === "amount" ? "· Valor da operação" : formatUnit(current)}{current.isOutlier || current.dataQuality === "atypical" ? <Info size={12} aria-label="Valor atípico" /> : null}</span>;
  const currentRate = current.rateAvg as number; const otherRate = other.rateAvg as number;
  const better = current.kind === "rate" && returnMode ? currentRate > otherRate : currentRate < otherRate;
  const equal = currentRate === otherRate;
  return <span className={cn("inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-extrabold tabular-nums", equal && "bg-[#eef1f0] text-[#687775]", !equal && better && "bg-[#dcfce7] text-[#15803d]", !equal && !better && "bg-[#fee2e2] text-[#b91c1c]")}>{value} <span className="text-[10px] font-bold uppercase tracking-wide opacity-70">{formatUnit(current)}</span>{current.isOutlier ? <Info size={12} aria-label="Valor atípico" /> : null}</span>;
}

function offerSummary(product: FinanceProduct) { return `${product.offerCount ?? 1} ${product.offerCount === 1 ? "oferta" : "ofertas"} · ${formatValue(product.rateMin, product.unit)}–${formatValue(product.rateMax, product.unit)}`; }

function SourceEvidence({ product }: { product: FinanceProduct }) {
  const mapping = product.technical?.official;
  const sourceText = mapping ? `${mapping.schemaFamily}${mapping.schemaVersion ? ` v${mapping.schemaVersion}` : ""}` : product.technical?.family ?? "família não identificada";
  return <div className="mt-2 text-[10px] font-semibold text-[#71837e]">Fonte: {product.technical?.sourceEndpoint ? <a href={product.technical.sourceEndpoint} target="_blank" rel="noreferrer" title={mapping ? `${mapping.meaning}. Campo: ${mapping.jsonPath}. ${mapping.conversion}.` : "Endpoint listado no diretório Open Finance Brasil"} className="underline decoration-dotted underline-offset-2 hover:text-[#102236]">Open Finance Brasil · {sourceText}</a> : `Open Finance Brasil · ${sourceText}`}<span className="block">Atualizado em {exactProductUpdatedLabel(product.lastUpdated)}</span></div>;
}

type BankComparison = { institution: string; shortName: string; product: FinanceProduct };
type ComparisonBundle = { left: FinanceProduct; competitors: BankComparison[] };

export function ComparePanel({ products, vertical, competitor, returnMode, onCompetitorSearch, onReturnMode }: { products: FinanceProduct[]; vertical: Vertical; competitor: string; competitorSearch: string; returnMode: boolean; onCompetitorSearch: (value: string, code?: string) => void; onReturnMode: (value: boolean) => void }) {
  const available = institutionsFromProducts(products);
  const sofisa = products.filter(product => product.institutionCode === "sofisa");
  const comparableCompetitors = available.filter(bank => !bank.isSofisa && pairProducts(sofisa, products.filter(product => product.institutionCode === bank.code)).length > 0);
  const allowedCodes = new Set(comparableCompetitors.map(bank => bank.code));
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  useEffect(() => {
    const valid = selectedCodes.filter(code => allowedCodes.has(code)).slice(0, 3);
    if (valid.length) {
      if (valid.length !== selectedCodes.length) setSelectedCodes(valid);
      return;
    }
    const defaultCode = allowedCodes.has(competitor) ? competitor : comparableCompetitors[0]?.code;
    if (defaultCode) setSelectedCodes([defaultCode]);
  }, [competitor, comparableCompetitors.map(bank => bank.code).join("|")]);
  const selectSingle = (code: string) => {
    const bank = comparableCompetitors.find(item => item.code === code);
    if (!bank) return;
    setSelectedCodes([code]);
    onCompetitorSearch(bank.name, bank.code);
  };
  const toggleBank = (code: string) => {
    setSelectedCodes(current => {
      if (current.includes(code)) {
        const next = current.filter(value => value !== code);
        if (next[0]) onCompetitorSearch(comparableCompetitors.find(bank => bank.code === next[0])?.name ?? next[0], next[0]);
        return next;
      }
      if (current.length >= 3) return current;
      const next = [...current, code];
      if (next.length === 1) onCompetitorSearch(comparableCompetitors.find(bank => bank.code === code)?.name ?? code, code);
      return next;
    });
  };
  const comparisonGroups = new Map<string, ComparisonBundle>();
  for (const code of selectedCodes) {
    const bank = comparableCompetitors.find(item => item.code === code);
    if (!bank) continue;
    const rows: ComparisonRow[] = pairProducts(sofisa, products.filter(product => product.institutionCode === code));
    for (const { left, right } of rows) {
      const group = comparisonGroups.get(left.id) ?? { left, competitors: [] };
      group.competitors.push({ institution: bank.name, shortName: bank.shortName, product: right });
      comparisonGroups.set(left.id, group);
    }
  }
  const rows = [...comparisonGroups.values()];
  const advantages = rows.reduce((count, row) => count + row.competitors.filter(({ product }) => row.left.rateAvg !== null && product.rateAvg !== null && row.left.dataQuality !== "atypical" && product.dataQuality !== "atypical" && (returnMode && row.left.kind === "rate" ? row.left.rateAvg > product.rateAvg : row.left.rateAvg < product.rateAvg)).length, 0);
  return <div className="mt-5"><div className="mb-4 rounded-2xl border border-[#dce5df] bg-white p-4 shadow-sm"><div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between"><div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#eef4e9] text-[#16803d]"><Landmark size={18} /></div><div><div className="text-xs font-bold uppercase tracking-[0.12em] text-[#8a9b97]">Referência fixa</div><div className="mt-1 font-extrabold text-[#102236]">Banco Sofisa <span className="ml-1 rounded-full bg-[#d7f06b] px-2 py-0.5 text-[9px] uppercase tracking-wide text-[#415320]">Banco-base</span></div></div></div><div className="flex flex-col gap-2 sm:flex-row sm:items-center">{vertical === "investimentos" ? <label className="flex h-10 items-center gap-2 rounded-xl border border-[#dce5df] bg-[#fbfcfb] px-3 text-xs font-bold text-[#506967]"><input type="checkbox" checked={returnMode} onChange={event => onReturnMode(event.target.checked)} className="accent-[#102236]" /> Rentabilidade: maior = verde</label> : null}</div></div><div className="mt-4"><p className="mb-2 text-[10px] font-extrabold uppercase tracking-[.12em] text-[#8a9b97]">Selecione até 3 concorrentes para comparação simultânea</p><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{comparableCompetitors.map(bank => <label key={bank.code} className={cn("flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold", selectedCodes.includes(bank.code) ? "border-[#a8bd72] bg-[#f7fae9] text-[#30463f]" : "border-[#dce5df] bg-[#fbfcfb] text-[#506967]", !selectedCodes.includes(bank.code) && selectedCodes.length >= 3 && "cursor-not-allowed opacity-50")}><input type="checkbox" checked={selectedCodes.includes(bank.code)} disabled={!selectedCodes.includes(bank.code) && selectedCodes.length >= 3} onChange={() => toggleBank(bank.code)} className="accent-[#102236]" />{bank.name}</label>)}</div></div>{comparableCompetitors.length ? <div className="mt-3 flex flex-wrap items-center gap-2"><span className="text-[10px] text-[#71837e]">Atalho para selecionar um banco:</span><select value={selectedCodes[0] ?? ""} aria-label="Selecionar banco concorrente principal" onChange={event => selectSingle(event.target.value)} className="h-9 rounded-xl border border-[#b9cbc3] bg-[#fbfcfb] px-3 text-xs font-semibold text-[#102236]">{comparableCompetitors.map(bank => <option key={bank.code} value={bank.code}>{bank.name}</option>)}</select></div> : null}</div><div className="mb-4 text-xs text-[#71837e]">Só aparecem pares com mesma categoria, modalidade, métrica, unidade, base, indexador e condições de prazo/liquidez. Ofertas repetidas são consolidadas pela mediana; valor/frequência desconhecidos permanecem neutros.</div><div className="overflow-hidden rounded-2xl border border-[#dce5df] bg-white shadow-[0_10px_28px_rgba(16,34,54,0.04)]">{rows.length ? rows.map(({ left, competitors: rightProducts }) => <div key={left.id} className="border-b border-[#edf1ee] p-4 last:border-0 md:p-5"><div className="mb-3 flex items-center justify-between gap-3"><div><div className="text-sm font-extrabold text-[#243b4d]">{left.category} · {formatUnit(left)}</div><div className="mt-1 text-xs text-[#879792]">{offerSummary(left)}{rightProducts.map(item => ` · ${item.shortName}: ${offerSummary(item.product)}`).join("")}</div></div><span className="rounded-full bg-[#f1f3f2] px-2 py-1 text-[10px] font-bold text-[#71837e]">{left.kind === "fee" ? "Tarifa" : left.kind === "rate" ? "Taxa" : "Valor da operação"}</span></div><div className={cn("grid gap-3", rightProducts.length >= 3 ? "xl:grid-cols-4" : rightProducts.length === 2 ? "md:grid-cols-3" : "md:grid-cols-2")}><div className="rounded-xl border border-[#d7e5bd] bg-[#fbfce9] p-4"><div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#66752a]">Banco Sofisa · referência</div><div className="mt-2 text-xs font-bold text-[#243b4d]">{baseOffer(left)}</div><div className="mt-3"><ComparisonValue current={left} other={rightProducts[0]?.product} returnMode={returnMode} /></div><div className="mt-2 text-[10px] font-semibold text-[#71837e]">Custo anual estimado: {annualizedCost(left) === null ? "Não calculável com a periodicidade informada" : formatValue(annualizedCost(left), "R$")}</div><SourceEvidence product={left} /></div>{rightProducts.map(({ institution, shortName, product }) => <div key={`${left.id}-${product.id}`} className="rounded-xl border border-[#dce5df] bg-[#f8fbf8] p-4"><div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#506967]">{institution}</div><div className="mt-2 text-xs font-bold text-[#243b4d]">{baseOffer(product)}</div><div className="mt-3"><ComparisonValue current={product} other={left} returnMode={returnMode} /></div><div className="mt-2 text-[10px] font-semibold text-[#71837e]">Custo anual estimado: {annualizedCost(product) === null ? "Não calculável com a periodicidade informada" : formatValue(annualizedCost(product), "R$")}</div><SourceEvidence product={product} /></div>)}</div></div>) : <div className="p-8 text-center text-sm font-semibold text-[#71837e]">{selectedCodes.length ? "Os concorrentes selecionados não têm pares comparáveis para a categoria atual." : "Selecione de um a três concorrentes com dados compatíveis para iniciar a comparação."}</div>}<div className="flex items-center justify-between border-t border-[#e6ece8] bg-[#fbfcfb] px-5 py-4 text-xs text-[#71837e]"><span><strong className="text-[#102236]">{advantages}</strong> comparações em que o Sofisa apresenta condição mais favorável</span><span className="inline-flex items-center gap-1 font-semibold"><ShieldCheck size={14} className="text-[#16803d]" /> pareamento por condição</span></div></div></div>;
}
