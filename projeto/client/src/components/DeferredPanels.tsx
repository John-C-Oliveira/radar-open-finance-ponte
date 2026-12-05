import { ExternalLink, Info, Landmark, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { commercialLabelForFamily, type FinanceProduct, type Institution, type Vertical } from "@shared/openFinance";

function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

const institutionColors = ["#D7F06B", "#F39C35", "#8B5CF6", "#E11D48", "#F97316", "#0EA5E9", "#EAB308", "#EF4444", "#111827", "#2563EB", "#64748B"];

function institutionsFromProducts(products: FinanceProduct[]): Institution[] {
  const byCode = new Map<string, Institution>();
  for (const product of products) {
    if (byCode.has(product.institutionCode)) continue;
    byCode.set(product.institutionCode, {
      code: product.institutionCode,
      name: product.institution,
      shortName: product.institution.length > 18 ? `${product.institution.slice(0, 18)}…` : product.institution,
      color: product.isSofisa ? "#D7F06B" : institutionColors[byCode.size % institutionColors.length],
      isSofisa: product.isSofisa,
    });
  }
  return [...byCode.values()].sort((a, b) => Number(b.isSofisa) - Number(a.isSofisa) || a.name.localeCompare(b.name, "pt-BR"));
}

function exactProductUpdatedLabel(date?: string) {
  if (!date || new Date(date).getTime() <= 0) return "Data indisponível";
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(date));
  return `${formatted} · horário de Brasília`;
}
 
function normalizeSearchText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function technicalFamily(product: FinanceProduct) {
  return product.detail.split(" · ")[0]?.toLowerCase() ?? "";
}

function commercialProductLabel(product: FinanceProduct) {
  const family = technicalFamily(product);
  if (family) return product.product.includes("—") || product.product.includes("Oferta")
    ? product.product
    : commercialLabelForFamily(family, product.category);
  return product.product;
}

function commercialAvailabilityLabel(product: FinanceProduct) {
  if (product.rateAvg === null || product.dataQuality === "missing" || product.dataQuality === "unavailable") return "Sem dado";
  return product.source === "public-directory"
    ? `Dados públicos · atualizado em ${exactProductUpdatedLabel(product.lastUpdated)}`
    : `Dados de referência · atualizado em ${exactProductUpdatedLabel(product.lastUpdated)}`;
}

function formatUnit(product: FinanceProduct) {
  if (product.unit === "—") return "Sem unidade";
  return `${product.unit}${product.periodicity ? ` ${product.periodicity}` : ""}`;
}

function annualizedCost(product?: FinanceProduct) {
  if (!product || product.unit !== "R$" || product.rateAvg === null) return null;
  if (product.periodicity === "mensal") return product.rateAvg * 12;
  if (product.periodicity === "anual") return product.rateAvg;
  return null;
}

function pairProductsByCategoryAndUnit(leftProducts: FinanceProduct[], rightProducts: FinanceProduct[]) {
  const groups = new Map<string, { left: FinanceProduct[]; right: FinanceProduct[] }>();
  const add = (side: "left" | "right", product: FinanceProduct) => {
    if (product.rateAvg === null || product.dataQuality === "missing" || product.dataQuality === "unavailable") return;
    const key = `${product.category}|${product.unit}|${product.periodicity}`;
    const group = groups.get(key) ?? { left: [], right: [] };
    group[side].push(product);
    groups.set(key, group);
  };
  leftProducts.forEach(product => add("left", product));
  rightProducts.forEach(product => add("right", product));
  return [...groups.values()].flatMap(group =>
    group.left.slice(0, Math.min(group.left.length, group.right.length)).map((left, index) => ({
      left,
      right: group.right[index],
    }))
  );
}

function formatValue(value: number | null, unit: string) {
  if (value === null || Number.isNaN(value)) return "—";
  if (unit === "R$") {
    return value === 0
      ? "Grátis"
      : value.toLocaleString("pt-BR", {
          style: "currency",
          currency: "BRL",
          maximumFractionDigits: 2,
        });
  }
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function formatRange(product: FinanceProduct) {
  if (product.rateMin === null && product.rateMax === null) return "Não oferta";
  if (product.rateMin === product.rateMax)
    return formatValue(product.rateAvg, product.unit);
  return `${formatValue(product.rateMin, product.unit)} — ${formatValue(product.rateMax, product.unit)}`;
}

function updatedLabel(date?: string) {
  if (!date) return "aguardando sincronização";
  const minutes = Math.max(
    0,
    Math.round((Date.now() - new Date(date).getTime()) / 60000)
  );
  if (minutes < 1) return "agora mesmo";
  if (minutes === 1) return "há 1 min";
  if (minutes < 60) return `há ${minutes} min`;
  return `há ${Math.round(minutes / 60)}h`;
}

function exactUpdatedLabel(date?: string) {
  if (!date || new Date(date).getTime() <= 0) return "Aguardando primeira sincronização";
  const formatted = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(date));
  return `${formatted} · horário de Brasília`;
}


export function MiniBars({ products, vertical: _vertical, isLoading = false }: { products: FinanceProduct[]; vertical: Vertical; isLoading?: boolean }) {
  const valid = products.filter(p => p.rateAvg !== null && p.dataQuality === "valid");
  const categories = [...new Set(valid.map(p => p.category))];
  const defaultCategory = categories.find(category => new Set(valid.filter(p => p.category === category).map(p => p.institutionCode)).size >= 3) ?? categories[0] ?? "";
  const [category, setCategory] = useState<string>(defaultCategory);
  const rows = valid.filter(p => p.category === category);
  const units = [...new Set(rows.map(p => p.unit))];
  const unit = units[0] ?? "";
  const banks = institutionsFromProducts(rows.filter(p => p.unit === unit)).slice(0, 7);
  const medians = banks.map(bank => { const values = rows.filter(p => p.institutionCode === bank.code && p.unit === unit).map(p => p.rateAvg as number).sort((a,b) => a-b); return { bank, value: values.length ? values[Math.floor(values.length / 2)] : null }; });
  const max = Math.max(...medians.map(item => item.value ?? 0), 0);
  if (isLoading) return <div className="mt-5 h-44 animate-pulse rounded-xl border border-[#e3ebe4] bg-[#edf2ed]" aria-label="Carregando gráfico" />;
  return <div className="mt-5 rounded-xl border border-[#e3ebe4] bg-[#fbfdfb] p-3"><div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#58706c]"><span>{category || "Sem categoria"} · {unit || "Sem unidade"} · mediana por instituição</span><select aria-label="Selecionar categoria do gráfico" value={category} onChange={event => setCategory(event.target.value)} className="rounded border border-[#dce5df] bg-white px-2 py-1 text-[10px]">{categories.map(item => <option key={item}>{item}</option>)}</select></div><div className="flex h-36 items-end gap-3 overflow-visible px-2 pt-5">{medians.map(({ bank, value }) => <div key={bank.code} className="flex min-w-0 flex-1 flex-col items-center gap-2"><div className="relative flex h-28 w-full items-end justify-center rounded-t-lg bg-[#edf2ed]" title={value === null ? `${bank.name}: Sem dado` : `${bank.name}: ${value}`}><span className="absolute -top-5 text-[10px] font-extrabold tabular-nums text-[#405a58]">{value === null ? "Sem dado" : value.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}</span>{value !== null ? <div className={bank.isSofisa ? "w-3/5 rounded-t-md bg-[#102236]" : "w-3/5 rounded-t-md bg-[#9cb7af]"} style={{ height: `${Math.max(4, max ? (value / max) * 100 : 4)}%` }} /> : null}</div><span title={bank.name} className="max-w-full truncate text-[9px] font-bold uppercase tracking-wide">{bank.shortName}</span></div>)}</div></div>;
}


function ComparisonValue({
  left,
  right,
  side,
  returnMode,
}: {
  left?: FinanceProduct;
  right?: FinanceProduct;
  side: "left" | "right";
  returnMode: boolean;
}) {
  const current = side === "left" ? left : right;
  if (!current || current.rateAvg === null || current.dataQuality === "missing" || current.dataQuality === "unavailable")
    return (
      <span className="text-sm font-semibold text-[#8c9998]">Sem dado</span>
    );
  const other = side === "left" ? right : left;
  if (current.dataQuality === "illustrative" || other?.dataQuality === "illustrative") return <span className="text-sm font-extrabold text-[#6b7280]">{formatValue(current.rateAvg, current.unit)} {formatUnit(current)} · Ilustrativo</span>;
  if (!other || other.rateAvg === null || other.dataQuality === "missing" || other.dataQuality === "unavailable")
    return (
      <span className="text-sm font-extrabold text-[#6b7280]">
        {formatValue(current.rateAvg, current.unit)} {formatUnit(current)}
      </span>
    );
  const lowerIsBetter = !(returnMode && current.periodicity.includes("CDI"));
  const equal = current.rateAvg === other.rateAvg;
  const better = lowerIsBetter
    ? current.rateAvg < other.rateAvg
    : current.rateAvg > other.rateAvg;
  const tone = equal ? "neutral" : better ? "good" : "bad";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-extrabold tabular-nums",
        tone === "good" && "bg-[#dcfce7] text-[#15803d]",
        tone === "bad" && "bg-[#fee2e2] text-[#b91c1c]",
        tone === "neutral" && "bg-[#eef1f0] text-[#687775]"
      )}
    >
      {formatValue(current.rateAvg, current.unit)}{" "}
      <span className="text-[10px] font-bold uppercase tracking-wide opacity-70">
        {formatUnit(current)}
      </span>
      {current.isOutlier ? <span title="Valor atípico: mediana usada"><Info size={12} aria-label="Valor atípico" /></span> : null}
    </span>
  );
}

export function ComparePanel({
  products,
  vertical,
  competitor,
  competitorSearch,
  returnMode,
  onCompetitorSearch,
  onReturnMode,
}: {
  products: FinanceProduct[]; vertical: Vertical; competitor: string; competitorSearch: string; returnMode: boolean;
  onCompetitorSearch: (value: string, code?: string) => void; onReturnMode: (value: boolean) => void;
}) {
  const availableInstitutions = institutionsFromProducts(products);
  const competitorInstitution =
    availableInstitutions.find(item => item.code === competitor) ?? availableInstitutions.find(item => !item.isSofisa);
  const sofisaProducts = products.filter(
    product => product.institutionCode === "sofisa"
  );
  const competitorProducts = products.filter(
    product => product.institutionCode === competitor
  );
  const rows = pairProductsByCategoryAndUnit(sofisaProducts, competitorProducts);
  const advantages = rows.filter(({ left, right }) => {
    if (!right || left.rateAvg === null || right.rateAvg === null || left.dataQuality === "missing" || right.dataQuality === "missing" || left.dataQuality === "illustrative" || right.dataQuality === "illustrative") return false;
    const lowerIsBetter = !(returnMode && left.periodicity.includes("CDI"));
    return lowerIsBetter
      ? left.rateAvg < right.rateAvg
      : left.rateAvg > right.rateAvg;
  }).length;

  const chooseCompetitor = (value: string) => {
    const normalized = normalizeSearchText(value);
    const found = availableInstitutions.find(
      item =>
        !item.isSofisa &&
        [item.name, item.shortName, item.code].some(
          label =>
            normalizeSearchText(label) === normalized ||
            normalizeSearchText(label).includes(normalized)
        )
    );
    onCompetitorSearch(value, found?.code);
  };

  return (
    <div className="mt-5">
      <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-[#dce5df] bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#eef4e9] text-[#16803d]">
            <Landmark size={18} />
          </div>
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.12em] text-[#8a9b97]">
              Coluna fixa
            </div>
            <div className="mt-1 font-extrabold text-[#102236]">
              Banco Sofisa{" "}
              <span className="ml-1 rounded-full bg-[#d7f06b] px-2 py-0.5 text-[9px] uppercase tracking-wide text-[#415320]">
                Meu banco
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative">
            <select
              value={competitor}
              aria-label="Selecionar banco concorrente"
              onChange={event => {
                const bank = availableInstitutions.find(item => item.code === event.target.value);
                if (bank) chooseCompetitor(bank.name);
              }}
              className="h-10 w-full appearance-auto rounded-xl border border-[#b9cbc3] bg-[#fbfcfb] px-3 pr-8 text-sm font-semibold text-[#102236] outline-none focus:border-[#6d8f3f] focus:ring-2 focus:ring-[#d7f06b]/50 sm:w-[240px]"
            >
              {availableInstitutions.filter(bank => !bank.isSofisa).map(bank => (
                <option key={bank.code} value={bank.code}>{bank.name}</option>
              ))}
            </select>
          </div>
          {vertical === "investimentos" ? (
            <label className="flex h-10 items-center gap-2 rounded-xl border border-[#dce5df] bg-[#fbfcfb] px-3 text-xs font-bold text-[#506967]">
              <input
                type="checkbox"
                checked={returnMode}
                onChange={event => onReturnMode(event.target.checked)}
                className="accent-[#102236]"
              />{" "}
              Rentabilidade: maior = verde
            </label>
          ) : null}
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#71837e]">
          Comparando condições pareadas por categoria, modalidade, unidade e periodicidade, não pelo nome técnico. {" "}
          <span className="ml-2 font-semibold text-[#506967]">Para taxas e tarifas, menor é melhor.</span>
        </div>
        <div className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-wide text-[#71837e]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#16a34a]" /> melhor
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#dc2626]" /> mais alto
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-[#9ca3af]" /> neutro
          </span>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#dce5df] bg-white shadow-[0_10px_28px_rgba(16,34,54,0.04)]">
        {rows.length ? rows.map(({ left, right }, index) => (
          <div key={`${left.id}-${index}`} className="border-b border-[#edf1ee] p-4 last:border-0 md:p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-extrabold text-[#243b4d]">{left.category} · {formatUnit(left)}</div>
                <div className="mt-1 text-xs text-[#879792]">Modalidade pareada entre os dois bancos</div>
              </div>
              <span className="rounded-full bg-[#f1f3f2] px-2 py-1 text-[10px] font-bold text-[#71837e]">mesma categoria/modalidade</span>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-[#d7e5bd] bg-[#fbfce9] p-4">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#66752a]">Banco Sofisa · esquerda</div>
                <div className="mt-2 text-xs font-bold text-[#243b4d]">{commercialProductLabel(left)}</div>
                <div className="mt-3"><ComparisonValue left={left} right={right} side="left" returnMode={returnMode} /></div>
                <div className="mt-3 text-[10px] font-semibold text-[#71837e]">Atualizado em {exactProductUpdatedLabel(left.lastUpdated)}</div>
                <div className="mt-2 text-[10px] font-semibold text-[#71837e]">Custo anual estimado: {annualizedCost(left) === null ? "Sem dado" : formatValue(annualizedCost(left), "R$")}</div>
                <div className="mt-2 text-[10px] leading-4 text-[#879792]">Condições públicas de referência (Open Finance Brasil); podem não refletir ofertas personalizadas.</div>
              </div>
              <div className="rounded-xl border border-[#dce5df] bg-[#f8fbf8] p-4">
                <div className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#506967]">{competitorInstitution?.shortName ?? "Concorrente"} · direita</div>
                <div className="mt-2 text-xs font-bold text-[#243b4d]">{commercialProductLabel(right)}</div>
                <div className="mt-3"><ComparisonValue left={left} right={right} side="right" returnMode={returnMode} /></div>
                <div className="mt-3 text-[10px] font-semibold text-[#71837e]">Atualizado em {exactProductUpdatedLabel(right.lastUpdated)}</div>
                <div className="mt-2 text-[10px] font-semibold text-[#71837e]">Custo anual estimado: {annualizedCost(right) === null ? "Sem dado" : formatValue(annualizedCost(right), "R$")}</div>
                <div className="mt-2 text-[10px] leading-4 text-[#879792]">Condições públicas de referência (Open Finance Brasil); podem não refletir ofertas personalizadas.</div>
              </div>
            </div>
          </div>
        )) : (
          <div className="p-8 text-center text-sm font-semibold text-[#71837e]">Nenhuma categoria/modalidade possui taxa válida nos dois bancos selecionados.</div>
        )}
        <div className="flex flex-col gap-3 border-t border-[#e6ece8] bg-[#fbfcfb] px-5 py-4 text-xs text-[#71837e] sm:flex-row sm:items-center sm:justify-between">
          <span>
            <strong className="text-[#102236]">{advantages}</strong> de{" "}
            {rows.length} modalidades favorecem o Sofisa nesta leitura.
          </span>
          <span className="inline-flex items-center gap-1 font-semibold">
            <ShieldCheck size={14} className="text-[#16803d]" /> regra aplicada
            automaticamente
          </span>
        </div>
      </div>
    </div>
  );
}

