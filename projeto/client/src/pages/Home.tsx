import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  Check,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  Database,
  ExternalLink,
  Info,
  Landmark,
  LayoutDashboard,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  WalletCards,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  commercialLabelForFamily,
  getPhaseLabel,
  getVerticalLabel,
  type Institution,
  type FinanceProduct,
  type Vertical,
} from "@shared/openFinance";
import { trpc } from "@/lib/trpc";

type ViewMode = "overview" | "compare";
type SortKey = "institution" | "product" | "rateAvg";

type AppProps = {
  vertical: Vertical;
  view: ViewMode;
  products: FinanceProduct[];
  meta?: {
    source: string;
    sourceLabel: string;
    fetchedAt: string;
    participantsCount: number | null;
    endpointsDiscovered?: number;
    endpointsSucceeded?: number;
    endpointsFailed?: number;
  };
  competitor: string;
  competitorSearch: string;
  returnMode: boolean;
  search: string;
  bankFilter: string;
  categoryFilter: string;
  sortKey: SortKey;
  categories: string[];
  onViewChange: (view: ViewMode) => void;
  onCompetitorSearch: (value: string, code?: string) => void;
  onReturnMode: (value: boolean) => void;
  onSearch: (value: string) => void;
  onBankFilter: (value: string) => void;
  onCategoryFilter: (value: string) => void;
  onSort: (value: SortKey) => void;
};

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

function LogoMark() {
  return (
    <div className="flex items-center gap-3">
      <div className="relative grid h-9 w-9 place-items-center rounded-xl bg-[#d7f06b] text-[#102236] shadow-[0_8px_22px_rgba(215,240,107,0.18)]">
        <span className="absolute left-[10px] top-[8px] h-[18px] w-[3px] rounded-full bg-[#102236]" />
        <span className="absolute left-[12px] top-[15px] h-[3px] w-[15px] rotate-[-30deg] rounded-full bg-[#102236]" />
        <span className="absolute left-[22px] top-[11px] h-[8px] w-[3px] rotate-[30deg] rounded-full bg-[#102236]" />
      </div>
      <div className="leading-none">
        <div className="text-[11px] font-black tracking-[0.18em] text-[#d7f06b]">
          RADAR
        </div>
        <div className="mt-1 text-[10px] font-semibold tracking-[0.12em] text-[#8da0ad]">
          OPEN FINANCE
        </div>
      </div>
    </div>
  );
}

function SourcePill({
  source,
  participants,
}: {
  source?: string;
  participants?: number | null;
}) {
  const isPublic = source === "public-directory";
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-[#dce4df] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#59706d] shadow-sm">
      <span
        className={cn(
          "h-2 w-2 rounded-full",
          isPublic ? "bg-[#16a34a]" : "bg-[#f1b84b]"
        )}
      />
      {isPublic ? "Diretório oficial" : "Fallback monitorado"}
      {participants ? (
        <span className="text-[#91a19d]">
          · {participants.toLocaleString("pt-BR")} participantes
        </span>
      ) : null}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  foot,
  tone,
  isLoading = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  foot: React.ReactNode;
  tone: string;
  isLoading?: boolean;
}) {
  return (
    <div className="stat-card">
      <div className={cn("stat-icon", tone)}>{icon}</div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{isLoading ? <div className="h-8 w-20 animate-pulse rounded bg-[#edf2ed]" /> : value}</div>
      <div className="stat-foot">{isLoading ? <div className="h-3 w-28 animate-pulse rounded bg-[#edf2ed]" /> : foot}</div>
    </div>
  );
}

function MiniBars({
  products,
  vertical,
  isLoading = false,
}: {
  products: FinanceProduct[];
  vertical: Vertical;
  isLoading?: boolean;
}) {
  if (isLoading) return <div className="mt-5 h-44 animate-pulse rounded-xl border border-[#e3ebe4] bg-[#edf2ed]" aria-label="Carregando gráfico" />;
  const availableInstitutions = institutionsFromProducts(products);
  const metricLabel = vertical === "investimentos" ? "% do CDI mediano" : "valor mediano do snapshot";
  return (
    <div className="mt-5 rounded-xl border border-[#e3ebe4] bg-[#fbfdfb] p-3">
      <div className="mb-3 flex items-center gap-2 text-[11px] font-semibold text-[#58706c]">
        <span className="h-2 w-2 rounded-full bg-[#102236]" /> {metricLabel} · comparação por instituição
      </div>
      <div className="flex h-36 items-end gap-3 overflow-visible px-2 pt-5">
      {availableInstitutions.slice(0, 7).map((bank, index) => {
        const rows = products.filter(
          product => product.institutionCode === bank.code
        );
        const values = rows.map(row => row.rateAvg).filter((value): value is number => value !== null);
        const average = values.length ? [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] : 0;
        const rawHeight = vertical === "investimentos" ? average / 1.2 : average * 4;
        const height = Math.max(18, Math.min(92, rawHeight + index * 4));
        return (
          <div
            key={bank.code}
            className="flex min-w-0 flex-1 flex-col items-center gap-2"
          >
            <div className="relative flex h-28 w-full items-end justify-center rounded-t-lg bg-[#edf2ed]" title={`${bank.name}: ${average.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}`}>
              <span className="absolute -top-5 text-[10px] font-extrabold tabular-nums text-[#405a58]">
                {average ? average.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : "Sem dado"}
              </span>
              <div
                className={cn(
                  "w-3/5 rounded-t-md transition-all duration-500",
                  bank.isSofisa ? "bg-[#102236]" : "bg-[#9cb7af]"
                )}
                style={{ height: `${height}%` }}
              />
            </div>
            <span
              title={bank.name}
              className={cn(
                "max-w-full truncate text-[9px] font-bold uppercase tracking-wide",
                bank.isSofisa ? "text-[#102236]" : "text-[#78908a]"
              )}
            >
              {bank.shortName}
            </span>
          </div>
        );
      })}
      </div>
    </div>
  );
}

function Sidebar({
  view,
  onViewChange,
  mobileNav,
  onClose,
  monitoredCount,
}: {
  view: ViewMode;
  onViewChange: (view: ViewMode) => void;
  mobileNav: boolean;
  onClose: () => void;
  monitoredCount: number;
}) {
  return (
    <aside
      className={cn(
        "fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col bg-[#102236] px-5 py-5 transition-transform duration-300 lg:translate-x-0",
        mobileNav ? "translate-x-0" : "-translate-x-full"
      )}
    >
      <div className="flex items-center justify-between px-1">
        <LogoMark />
        <button
          className="rounded-lg p-2 text-[#8da0ad] hover:bg-white/10 lg:hidden"
          onClick={onClose}
          aria-label="Fechar menu"
        >
          <X size={18} />
        </button>
      </div>
      <div className="mt-11 rounded-2xl border border-white/10 bg-white/[0.05] p-3">
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#8da0ad]">
          <Activity size={13} className="text-[#d7f06b]" /> Status do radar
        </div>
        <div className="mt-4 flex items-end justify-between">
          <span className="text-2xl font-extrabold text-white">{monitoredCount || "—"}</span>
          <span className="pb-1 text-[11px] text-[#8da0ad]">instituições</span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-[82%] rounded-full bg-[#d7f06b]" />
        </div>
        <p className="mt-2 text-[11px] leading-4 text-[#8da0ad]">
          Cobertura monitorada para leitura comparativa.
        </p>
      </div>
      <nav className="mt-10 flex-1 space-y-2">
        <div className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[#607684]">
          Workspace
        </div>
        <button
          onClick={() => onViewChange("overview")}
          className={cn(
            "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition",
            view === "overview"
              ? "bg-[#d7f06b] text-[#102236]"
              : "text-[#b7c4c8] hover:bg-white/10"
          )}
        >
          <LayoutDashboard size={17} /> Todos os bancos
        </button>
        <button
          onClick={() => onViewChange("compare")}
          className={cn(
            "flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition",
            view === "compare"
              ? "bg-[#d7f06b] text-[#102236]"
              : "text-[#b7c4c8] hover:bg-white/10"
          )}
        >
          <BarChart3 size={17} /> Análise conjunta
        </button>
        <div className="my-6 h-px bg-white/10" />
        <div className="px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[#607684]">
          Dados monitorados
        </div>
        <div className="mt-3 space-y-1.5 px-3 text-xs text-[#8da0ad]">
          <div className="flex items-center gap-2">
            <ShieldCheck size={14} className="text-[#d7f06b]" /> Fase 1 ·
            Dados bancários
          </div>
          <div className="flex items-center gap-2">
            <Sparkles size={14} className="text-[#d7f06b]" /> Fase 4A ·
            Investimentos
          </div>
        </div>
      </nav>
      <div className="rounded-xl border border-white/10 px-3 py-3 text-[11px] leading-4 text-[#8da0ad]">
        <div className="flex items-center gap-2 font-bold text-[#dbe4e5]">
          <Database size={14} /> Fonte pública
        </div>
        <p className="mt-1">Open Finance Brasil · dados abertos</p>
      </div>
    </aside>
  );
}

function OverviewPanel({
  products,
  categories,
  search,
  bankFilter,
  categoryFilter,
  sortKey,
  onSearch,
  onBankFilter,
  onCategoryFilter,
  onSort,
  isLoading = false,
}: Pick<
  AppProps,
  | "products"
  | "categories"
  | "search"
  | "bankFilter"
  | "categoryFilter"
  | "sortKey"
  | "onSearch"
  | "onBankFilter"
  | "onCategoryFilter"
  | "onSort"
> & { isLoading?: boolean }) {
  const availableInstitutions = institutionsFromProducts(products);
  const [visibleCount, setVisibleCount] = useState(50);
  const filteredProducts = useMemo(() => {
    const query = normalizeSearchText(search);
    return [...products]
      .filter(
        product =>
          bankFilter === "Todos os bancos" || product.institution === bankFilter
      )
      .filter(
        product =>
          categoryFilter === "Todas as categorias" ||
          product.category === categoryFilter
      )
      .filter(
        product =>
          !query ||
          [
            product.institution,
            product.product,
            product.category,
            commercialProductLabel(product),
          ]
            .join(" ")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .includes(query)
      )
      .sort((a, b) =>
        sortKey === "rateAvg"
          ? (a.rateAvg ?? Infinity) - (b.rateAvg ?? Infinity)
          : sortKey === "product"
            ? a.product.localeCompare(b.product, "pt-BR")
            : a.institution.localeCompare(b.institution, "pt-BR")
      );
  }, [products, search, bankFilter, categoryFilter, sortKey]);
  useEffect(() => setVisibleCount(50), [search, bankFilter, categoryFilter, sortKey, products]);
  const visibleProducts = filteredProducts.slice(0, visibleCount);
  const hasActiveFilters = Boolean(search.trim() || bankFilter !== "Todos os bancos" || categoryFilter !== "Todas as categorias");
  const clearFilters = () => {
    onSearch("");
    onBankFilter("Todos os bancos");
    onCategoryFilter("Todas as categorias");
  };

  return (
    <div className="mt-5 overflow-hidden rounded-2xl border border-[#dce5df] bg-white shadow-[0_10px_28px_rgba(16,34,54,0.04)]">
      <div className="border-b border-[#e6ece8] p-4">
        <div className="relative w-full min-w-[240px]">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9aaba6]"
            size={16}
          />
          <input
            value={search}
            onChange={event => onSearch(event.target.value)}
            placeholder="Buscar banco, produto ou modalidade..."
            aria-label="Buscar banco, produto ou modalidade"
            className="h-10 w-full rounded-xl border border-[#dce5df] bg-[#fbfcfb] pl-10 pr-4 text-sm outline-none transition placeholder:text-[#9aaba6] focus:border-[#9bb64a] focus:ring-2 focus:ring-[#d7f06b]/40"
          />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          <select
            value={bankFilter}
            onChange={event => onBankFilter(event.target.value)}
            aria-label="Filtrar por banco"
            className="h-10 rounded-xl border border-[#dce5df] bg-[#fbfcfb] px-3 text-xs font-bold text-[#506967] outline-none"
          >
            <option>Todos os bancos</option>
            {availableInstitutions.map(bank => (
              <option key={bank.code}>{bank.name}</option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={event => onCategoryFilter(event.target.value)}
            aria-label="Filtrar por categoria"
            className="h-10 rounded-xl border border-[#dce5df] bg-[#fbfcfb] px-3 text-xs font-bold text-[#506967] outline-none"
          >
            <option>Todas as categorias</option>
            {categories.map(category => (
              <option key={category}>{category}</option>
            ))}
          </select>
          <select
            value={sortKey}
            onChange={event => onSort(event.target.value as SortKey)}
            aria-label="Ordenar resultados"
            className="h-10 rounded-xl border border-[#dce5df] bg-[#fbfcfb] px-3 text-xs font-bold text-[#506967] outline-none"
          >
            <option value="institution">Ordenar: banco</option>
            <option value="product">Ordenar: produto</option>
            <option value="rateAvg">Ordenar: taxa média</option>
          </select>
        </div>
      </div>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[900px] text-left">
          <thead className="bg-[#f7faf7]">
            <tr>
              <th className="table-head">Instituição</th>
              <th className="table-head">Produto / modalidade</th>
              <th className="table-head">Mínima</th>
              <th className="table-head">Média</th>
              <th className="table-head">Máxima</th>
              <th className="table-head">Condição comercial</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#edf1ee]">
            {isLoading ? Array.from({ length: 5 }, (_, index) => (
              <tr key={`loading-${index}`}>
                {Array.from({ length: 6 }, (_, cell) => <td key={cell} className="px-5 py-5"><div className="h-4 animate-pulse rounded bg-[#edf2ed]" /></td>)}
              </tr>
            )) : visibleProducts.map((product, index) => (
              <tr
                key={`${product.id}-${index}`}
                className={cn(
                  "transition hover:bg-[#f8fbf8]",
                  product.isSofisa && "bg-[#fbfce9]"
                )}
              >
                <td className="table-cell">
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "h-8 w-1 rounded-full",
                        product.isSofisa ? "bg-[#d7f06b]" : "bg-[#e8eeea]"
                      )}
                    />
                    <div>
                      <div className="flex items-center gap-2 font-bold text-[#243b4d]">
                        {product.institution}
                        {product.dataQuality === "illustrative" ? <span className="rounded-full bg-[#fef3c7] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-[#713f12]">Ilustrativo</span> : null}
                        {product.isSofisa ? (
                          <span className="rounded-full bg-[#d7f06b] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-[#415320]">
                            Meu banco
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1 text-[10px] font-bold uppercase tracking-wide text-[#91a19d]">
                        {product.rateAvg === null
                          ? "Sem dado"
                          : product.dataQuality === "illustrative"
                            ? "Ilustrativo"
                            : product.source === "public-directory"
                            ? "Dados públicos"
                            : "Dados de referência"}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="table-cell">
                  <div className="font-bold text-[#405a58]">
                    {commercialProductLabel(product)}
                    {product.isOutlier ? <span className="ml-2 inline-flex text-[#9a6700]" title="Valor atípico: a mediana foi usada para reduzir o efeito de extremos"><Info size={13} aria-label="Valor atípico" /></span> : null}
                  </div>
                  <div className="mt-1 text-xs text-[#879792]">
                    {product.category} · {formatUnit(product)}
                  </div>
                </td>
                <td className="table-cell font-semibold tabular-nums text-[#667875]">
                  {formatValue(product.rateMin, product.unit)}
                </td>
                <td className="table-cell font-extrabold tabular-nums text-[#102236]">
                  {formatValue(product.rateAvg, product.unit)}
                </td>
                <td className="table-cell font-semibold tabular-nums text-[#667875]">
                  {formatValue(product.rateMax, product.unit)}
                </td>
                <td className="table-cell max-w-[250px] text-xs leading-5 text-[#71837e]">
                  {commercialAvailabilityLabel(product)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="divide-y divide-[#edf1ee] md:hidden">
        {isLoading ? Array.from({ length: 4 }, (_, index) => <div key={`mobile-loading-${index}`} className="h-28 animate-pulse bg-[#f4f7f3]" />) : visibleProducts.map((product, index) => (
          <div
            key={`${product.id}-${index}`}
            className={cn("p-4", product.isSofisa && "bg-[#fbfce9]")}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-extrabold text-[#243b4d]">
                  {product.institution}
                  {product.isSofisa ? (
                    <span className="rounded-full bg-[#d7f06b] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-[#415320]">
                      Meu banco
                    </span>
                  ) : null}
                </div>
                <div className="mt-1 text-xs text-[#879792]">
                  {commercialProductLabel(product)}
                  {product.isOutlier ? <span className="ml-2 inline-flex text-[#9a6700]" title="Valor atípico: mediana usada"><Info size={13} aria-label="Valor atípico" /></span> : null}
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-black text-[#102236]">
                  {formatValue(product.rateAvg, product.unit)}
                </div>
                <div className="mt-1 text-[10px] font-bold text-[#879792]">
                  {formatUnit(product)}
                </div>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-[#71837e]">
              <span>{formatRange(product)}</span>
              <span className="max-w-[58%] text-right">{commercialAvailabilityLabel(product)}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-[#e6ece8] px-4 py-3 text-[11px] font-semibold text-[#91a19d]">
        <span>{isLoading ? "Carregando dados..." : filteredProducts.length === 0 && hasActiveFilters ? `Nenhum resultado para '${search || "os filtros aplicados"}'` : `Exibindo ${visibleProducts.length} de ${filteredProducts.length} linhas`}</span>
        <span className="inline-flex items-center gap-1">
          <SlidersHorizontal size={13} /> filtros ativos em tempo real
        </span>
      </div>
      {!isLoading && filteredProducts.length === 0 ? (
        <div className="border-t border-[#e6ece8] p-10 text-center">
          <Search className="mx-auto text-[#7b928b]" size={28} aria-hidden="true" />
          <p className="mt-3 text-sm font-bold text-[#405a58]">Nenhum resultado para “{search || "os filtros aplicados"}”</p>
          <button type="button" onClick={clearFilters} className="mt-4 rounded-xl bg-[#102236] px-4 py-2.5 text-xs font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9bb64a]">Limpar busca e filtros</button>
        </div>
      ) : null}
      {!isLoading && visibleCount < filteredProducts.length ? (
        <div className="border-t border-[#e6ece8] p-4 text-center">
          <button type="button" onClick={() => setVisibleCount(count => count + 50)} className="rounded-xl border border-[#dce5df] bg-white px-4 py-2.5 text-xs font-bold text-[#405a58] hover:border-[#9bb64a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9bb64a]">Mostrar mais</button>
        </div>
      ) : null}
    </div>
  );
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

function ComparePanel({
  products,
  vertical,
  competitor,
  competitorSearch,
  returnMode,
  onCompetitorSearch,
  onReturnMode,
}: Pick<
  AppProps,
  | "products"
  | "vertical"
  | "competitor"
  | "competitorSearch"
  | "returnMode"
  | "onCompetitorSearch"
  | "onReturnMode"
>) {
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
          <button type="button" className="ml-1 inline-flex items-center gap-1 text-sm font-bold text-[#315bb5] hover:underline">
            Como ler <ExternalLink size={11} />
          </button>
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

export default function Home() {
  const [vertical, setVertical] = useState<Vertical>("conta");
  const [view, setView] = useState<ViewMode>("overview");
  const [search, setSearch] = useState("");
  const [bankFilter, setBankFilter] = useState("Todos os bancos");
  const [categoryFilter, setCategoryFilter] = useState("Todas as categorias");
  const [sortKey, setSortKey] = useState<SortKey>("institution");
  const [competitor, setCompetitor] = useState("nubank");
  const [competitorSearch, setCompetitorSearch] = useState("Nubank");
  const [returnMode, setReturnMode] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const snapshotQuery = trpc.market.snapshot.useQuery({ vertical });
  const refreshMutation = trpc.market.refresh.useMutation({
    onSuccess: result => {
      snapshotQuery.refetch();
      if (result.cooldown) {
        toast.info(result.message ?? "As taxas já foram sincronizadas há menos de 30 minutos (dados atualizados)");
      } else if (result.message && result.meta.source !== "public-directory") {
        toast.warning(result.message);
      } else {
        toast.success(
          result.meta.source === "public-directory"
            ? "Diretório oficial consultado e cache atualizado."
            : "Cache atualizado; últimos dados válidos preservados por instituição."
        );
      }
    },
    onError: () =>
      toast.error(
        "Não foi possível atualizar agora. O snapshot atual continua disponível."
      ),
  });
  useEffect(() => {
    if (!mobileNav) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileNav(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileNav]);
  useEffect(() => {
    if (!mobileNav) mobileMenuButtonRef.current?.focus();
  }, [mobileNav]);
  const products = snapshotQuery.data?.products ?? [];
  const meta = snapshotQuery.data?.meta;
  const availableInstitutions = institutionsFromProducts(products);
  useEffect(() => {
    if (!availableInstitutions.some(item => item.code === competitor)) {
      const next = availableInstitutions.find(item => !item.isSofisa);
      if (next) {
        setCompetitor(next.code);
        setCompetitorSearch(next.name);
      }
    }
  }, [products, competitor]);
  const categories = Array.from(
    new Set(products.map(product => product.category))
  );
  const competitorInstitution =
    availableInstitutions.find(item => item.code === competitor) ?? availableInstitutions.find(item => !item.isSofisa);
  const sofisaProducts = products.filter(
    product => product.institutionCode === "sofisa"
  );
  const competitorProducts = products.filter(
    product => product.institutionCode === competitor
  );
  const comparisonRows = pairProductsByCategoryAndUnit(sofisaProducts, competitorProducts);
  const focusProduct = sofisaProducts.find(product => vertical === "conta" ? product.unit === "R$" : product.category.toLowerCase().includes("invest")) ?? sofisaProducts[0];
  const advantages = comparisonRows.filter(({ left, right }) => {
    if (left.rateAvg === null || right.rateAvg === null || left.dataQuality === "missing" || right.dataQuality === "missing" || left.dataQuality === "illustrative" || right.dataQuality === "illustrative") return false;
    const lowerIsBetter = !(returnMode && left.periodicity.includes("CDI"));
    return lowerIsBetter
      ? left.rateAvg < right.rateAvg
      : left.rateAvg > right.rateAvg;
  }).length;
  const monitoredBanks = new Set(
    products.map(product => product.institutionCode)
  ).size;
  const categoriesForComparison = new Set(
    comparisonRows.map(row => row.left.category)
  ).size;
  const changeVertical = (value: Vertical) => {
    setVertical(value);
    setSearch("");
    setCategoryFilter("Todas as categorias");
  };

  return (
    <div className="min-h-screen bg-[#f4f7f3] text-[#102236]">
      <Sidebar
        view={view}
        onViewChange={setView}
        mobileNav={mobileNav}
        onClose={() => setMobileNav(false)}
        monitoredCount={monitoredBanks}
      />
      {mobileNav ? (
        <button
          aria-label="Fechar navegação"
          className="fixed inset-0 z-30 bg-[#07111e]/60 lg:hidden"
          onClick={() => setMobileNav(false)}
        />
      ) : null}
      <div className="lg:pl-[260px]">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-[#e1e9e4] bg-[#f4f7f3]/90 px-5 backdrop-blur-xl sm:px-8 lg:px-10">
          <div className="flex items-center gap-3">
            <button
              ref={mobileMenuButtonRef}
              className="rounded-xl border border-[#dce5df] bg-white p-2.5 text-[#506967] lg:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9bb64a]"
              onClick={() => setMobileNav(true)}
              aria-label="Abrir menu"
            >
              <Menu size={18} />
            </button>
            <div className="hidden h-7 w-px bg-[#dce5df] lg:block" />
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#78908a]">
                Inteligência competitiva
              </div>
              <div className="mt-1 text-sm font-bold text-[#102236]">
                Radar de condições comerciais
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <label className="hidden items-center gap-2 rounded-xl border border-[#dce5df] bg-white px-3 py-2 text-xs font-bold text-[#405a58] shadow-sm sm:flex">
              <span className="text-[10px] uppercase tracking-[0.1em] text-[#8a9b97]">
                Vertical
              </span>
              <select
                value={vertical}
                onChange={event =>
                  changeVertical(event.target.value as Vertical)
                }
                aria-label="Selecionar vertical de análise"
                className="bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-[#9bb64a]"
              >
                <option value="conta">Conta / Cartões</option>
                <option value="investimentos">Investimentos</option>
              </select>
              <ChevronDown size={14} />
            </label>
            <button
              type="button"
              aria-label="Atualizar taxas e condições monitoradas"
              onClick={() => refreshMutation.mutate({ vertical })}
              disabled={refreshMutation.isPending}
              className="inline-flex items-center gap-2 rounded-xl bg-[#102236] px-3.5 py-2.5 text-xs font-bold text-white shadow-[0_8px_18px_rgba(16,34,54,0.16)] transition hover:bg-[#1b344d] disabled:cursor-wait disabled:opacity-70"
            >
              <RefreshCw
                size={14}
                className={refreshMutation.isPending ? "animate-spin" : ""}
              />
              <span className="hidden sm:inline">Atualizar Taxas</span>
              <span className="sm:hidden">Atualizar</span>
            </button>
          </div>
        </header>
        <main className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
          <div className="mb-6 sm:hidden">
            <label className="flex items-center justify-between rounded-xl border border-[#dce5df] bg-white px-3 py-2.5 text-xs font-bold text-[#405a58]">
              <span className="text-[10px] uppercase tracking-[0.1em] text-[#8a9b97]">
                Vertical
              </span>
              <select
                value={vertical}
                onChange={event =>
                  changeVertical(event.target.value as Vertical)
                }
                aria-label="Selecionar vertical de análise"
                className="bg-transparent text-right outline-none focus-visible:ring-2 focus-visible:ring-[#9bb64a]"
              >
                <option value="conta">Conta / Cartões</option>
                <option value="investimentos">Investimentos</option>
              </select>
            </label>
          </div>
          {meta?.source === "fallback" ? <div role="alert" className="mb-5 rounded-xl border border-[#d6a323] bg-[#fef3c7] px-4 py-3 text-sm font-extrabold text-[#3f2a08]">Dados ilustrativos — coleta pública indisponível. Não use com clientes.</div> : null}
          <section className="relative overflow-hidden rounded-[28px] bg-[#102236] px-6 py-7 text-white shadow-[0_24px_50px_rgba(16,34,54,0.16)] sm:px-9 sm:py-9 lg:px-12 lg:py-11">
            <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full border-[40px] border-[#d7f06b]/10" />
            <div className="pointer-events-none absolute -bottom-28 right-40 h-56 w-56 rounded-full border-[24px] border-[#d7f06b]/10" />
            <div className="relative flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
              <div className="max-w-2xl">
                <div className="mb-4 flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#8da0ad]">
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-[#d7f06b]">
                    {getPhaseLabel(vertical)}
                  </span>
                  <span>Snapshot de mercado</span>
                </div>
                <h1 className="max-w-xl text-3xl font-black leading-[1.08] tracking-[-0.04em] sm:text-5xl">
                  Leia o mercado.
                  <br />
                  <span className="text-[#d7f06b]">Decida com contexto.</span>
                </h1>
                <p className="mt-5 max-w-lg text-sm leading-6 text-[#b6c5ca]">
                  Condições públicas de{" "}
                  {getVerticalLabel(vertical).toLowerCase()} organizadas para
                  você enxergar onde o Banco Sofisa abre vantagem — e onde
                  precisa reagir.
                </p>
              </div>
              <div className="min-w-[230px] rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-sm">
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.15em] text-[#8da0ad]">
                  <span>Última coleta</span>
                  <Clock3 size={14} />
                </div>
                <div className="mt-3 text-2xl font-extrabold">
                  {exactUpdatedLabel(meta?.fetchedAt)}
                </div>
                <div className="mt-1 text-xs text-[#8da0ad]">
                  {meta?.sourceLabel ?? "Carregando snapshot..."}
                  <br />
                  Fonte: Open Finance Brasil
                </div>
                <div className="mt-4 flex items-center gap-2 text-[11px] font-bold text-[#d7f06b]">
                  <span className="h-2 w-2 rounded-full bg-[#d7f06b]" />{" "}
                  Monitoramento ativo
                </div>
              </div>
            </div>
          </section>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={<Building2 size={17} />}
              label="Instituições monitoradas"
              value={monitoredBanks || "—"}
              foot={
                <>
                  com dados públicos disponíveis
                </>
              }
              tone="bg-[#e7f5e9] text-[#16803d]"
              isLoading={snapshotQuery.isLoading}
            />
            <StatCard
              icon={<WalletCards size={17} />}
              label="Produtos comparáveis"
              value={products.length || "—"}
              foot={<>em {categoriesForComparison || "—"} categorias</>}
              tone="bg-[#eaf0ff] text-[#315bb5]"
              isLoading={snapshotQuery.isLoading}
            />
            <StatCard
              icon={<TrendingUp size={17} />}
              label="Sofisa em vantagem"
              value={
                <>
                  {view === "compare" ? advantages : "—"}
                  {view === "compare" ? (
                    <span className="ml-1 text-base font-bold text-[#869692]">
                      / {comparisonRows.length}
                    </span>
                  ) : null}
                </>
              }
              foot={<>contra {competitorInstitution?.shortName ?? "nenhum concorrente"}</>}
              tone="bg-[#fff4de] text-[#bc7411]"
              isLoading={snapshotQuery.isLoading}
            />
            <StatCard
              icon={<CircleDollarSign size={17} />}
              label="Fonte do snapshot"
              value={
                meta?.source === "public-directory" ? "Público" : "Fallback"
              }
              foot={updatedLabel(meta?.fetchedAt)}
              tone="bg-[#f1eafa] text-[#7b43b4]"
              isLoading={snapshotQuery.isLoading}
            />
          </div>
          <section className="mt-8 grid gap-5 xl:grid-cols-[1.25fr_0.75fr]">
            <div className="panel-card">
              <div className="panel-header">
                <div>
                  <div className="section-kicker">Leitura rápida</div>
                  <h2 className="panel-title">Pulso do mercado</h2>
                </div>
                <SourcePill
                  source={meta?.source}
                  participants={meta?.participantsCount}
                />
              </div>
              <div className="mt-5 grid gap-5 md:grid-cols-[1fr_220px] md:items-end">
                <div>
                  <p className="max-w-md text-sm leading-6 text-[#647874]">
                    Uma visão de referência para identificar dispersão de preço
                    entre participantes monitorados. O Sofisa aparece em marinho
                    como linha de base.
                  </p>
                  <MiniBars products={products} vertical={vertical} isLoading={snapshotQuery.isLoading} />
                </div>
                <div className="rounded-2xl bg-[#f1f6f1] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#58706c]">
                      Produto em foco
                    </span>
                    <ArrowUpRight size={15} className="text-[#16803d]" />
                  </div>
                  <div className="mt-6 text-3xl font-black text-[#102236]">
                    {focusProduct ? formatValue(focusProduct.rateAvg, focusProduct.unit) : "Sem dado"}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-[#71837e]">
                    {focusProduct ? commercialProductLabel(focusProduct) : "Produto ainda não disponível"}
                  </div>
                  <div className="mt-5 flex items-center gap-2 text-xs font-bold text-[#315b3c]">
                    <ArrowDownRight size={14} />
                    {vertical === "conta" ? "Menor tarifa de manutenção entre os bancos monitorados" : "Abaixo da mediana do mercado monitorado"}
                  </div>
                </div>
              </div>
            </div>
            <div className="panel-card flex flex-col justify-between bg-[#d7f06b] !border-[#d7f06b]">
              <div>
                <div className="flex items-center justify-between">
                  <div className="section-kicker !text-[#4b5e2d]">
                    Próximo movimento
                  </div>
                  <Sparkles size={18} className="text-[#34441e]" />
                </div>
                <h2 className="mt-5 max-w-xs text-2xl font-black leading-tight tracking-[-0.04em] text-[#102236]">
                  Compare antes de decidir.
                </h2>
                <p className="mt-3 max-w-sm text-sm leading-6 text-[#34441e]">
                  Escolha um concorrente e veja o ranking de custo/benefício por
                  produto, sem perder o contexto do mercado.
                </p>
              </div>
              <button
                onClick={() => setView("compare")}
                className="mt-8 inline-flex w-fit items-center gap-2 rounded-xl bg-[#102236] px-4 py-3 text-xs font-extrabold text-white transition hover:bg-[#1b344d]"
              >
                Comparar com um concorrente <ArrowUpRight size={15} />
              </button>
            </div>
          </section>
          {snapshotQuery.isError ? (
            <div className="mt-8 rounded-2xl border border-[#fecaca] bg-[#fff7f7] p-5 text-sm text-[#991b1b]" role="alert">
              <div className="font-extrabold">Não foi possível carregar o snapshot.</div>
              <p className="mt-1 text-[#7f1d1d]">Tente novamente; os dados anteriores não foram alterados.</p>
              <button type="button" onClick={() => snapshotQuery.refetch()} className="mt-3 rounded-xl bg-[#102236] px-4 py-2.5 text-xs font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9bb64a]">Tentar novamente</button>
            </div>
          ) : null}
          <section className="mt-9">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div>
                <div className="section-kicker">Workspace de análise</div>
                <h2 className="mt-1 text-2xl font-black tracking-[-0.035em] text-[#102236]">
                  {view === "overview"
                    ? "Todos os bancos"
                    : "Sofisa vs. concorrente"}
                </h2>
                <p className="mt-2 text-sm text-[#71837e]">
                  {view === "overview"
                    ? "Varredura consolidada de taxas, tarifas e condições públicas."
                    : "Head-to-head por modalidade, com destaque automático para a melhor condição."}
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-xl border border-[#dce5df] bg-white p-1 shadow-sm">
                <button
                  onClick={() => setView("overview")}
                  className={cn(
                    "rounded-lg px-3 py-2 text-xs font-bold transition sm:px-4",
                    view === "overview"
                      ? "bg-[#102236] text-white"
                      : "text-[#71837e] hover:text-[#102236]"
                  )}
                >
                  Todos os bancos
                </button>
                <button
                  onClick={() => setView("compare")}
                  className={cn(
                    "rounded-lg px-3 py-2 text-xs font-bold transition sm:px-4",
                    view === "compare"
                      ? "bg-[#102236] text-white"
                      : "text-[#71837e] hover:text-[#102236]"
                  )}
                >
                  Análise conjunta
                </button>
              </div>
            </div>
            {view === "overview" ? (
              <OverviewPanel
                products={products}
                categories={categories}
                isLoading={snapshotQuery.isLoading}
                search={search}
                bankFilter={bankFilter}
                categoryFilter={categoryFilter}
                sortKey={sortKey}
                onSearch={setSearch}
                onBankFilter={setBankFilter}
                onCategoryFilter={setCategoryFilter}
                onSort={setSortKey}
              />
            ) : (
              <ComparePanel
                products={products}
                vertical={vertical}
                competitor={competitor}
                competitorSearch={competitorSearch}
                returnMode={returnMode}
                onCompetitorSearch={(value, code) => {
                  setCompetitorSearch(value);
                  if (code) setCompetitor(code);
                }}
                onReturnMode={setReturnMode}
              />
            )}
          </section>
          <footer className="mt-10 flex flex-col justify-between gap-3 border-t border-[#dce5df] py-5 text-[11px] leading-5 text-[#91a19d] sm:flex-row">
            <span>Radar Open Finance · Banco Sofisa como referência</span>
            <span className="inline-flex items-center gap-1">
              <Database size={13} /> Dados públicos, sem consentimento de
              clientes ·{" "}
              <a
                href="https://openfinancebrasil.org.br/"
                target="_blank"
                rel="noreferrer"
                className="font-bold text-[#607b76] hover:text-[#102236]"
              >
                fonte Open Finance Brasil
              </a>
            </span>
          </footer>
        </main>
      </div>
    </div>
  );
}
