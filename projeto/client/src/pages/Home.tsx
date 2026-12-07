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
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  getPhaseLabel,
  getVerticalLabel,
  type FinanceProduct,
  type Vertical,
  type Segment,
} from "@shared/openFinance";
import { trpc } from "@/lib/trpc";
import { annualizedCost, commercialAvailabilityLabel, commercialProductLabel, comparableProduct, cn, exactUpdatedLabel, formatRange, formatUnit, formatValue, institutionsFromProducts, normalizeSearchText, pairProducts, technicalFamily, updatedLabel } from "@/lib/financeView";
import { commercialMetric, CoveragePanel, DataStateBadge, GuidedSelector, RankingMetrica, ValueWithUnit } from "@/components/CommercialPanels";

const LazyMiniBars = lazy(() => import("@/components/DeferredPanels").then(module => ({ default: module.MiniBars })));
const LazyComparePanel = lazy(() => import("@/components/DeferredPanels").then(module => ({ default: module.ComparePanel })));
const LazyClaimPanel = lazy(() => import("@/components/ClaimPanel"));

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
  const sourceLabel = isPublic ? "Diretório oficial" : source === "unavailable" ? "Sem coleta confirmada" : source === "fallback" ? "Dado legado não confiável" : "Carregando fonte";
  return (
    <div className="inline-flex items-center gap-2 rounded-full border border-[#dce4df] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#59706d] shadow-sm">
      <span
        className={cn(
          "h-2 w-2 rounded-full",
          isPublic ? "bg-[#16a34a]" : source === "unavailable" ? "bg-[#f1b84b]" : "bg-[#9aa9a5]"
        )}
      />
      {sourceLabel}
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

function Sidebar({
  view,
  onViewChange,
  mobileNav,
  onClose,
  monitoredCount,
  endpointsSucceeded,
  endpointsDiscovered,
}: {
  view: ViewMode;
  onViewChange: (view: ViewMode) => void;
  mobileNav: boolean;
  onClose: () => void;
  monitoredCount: number;
  endpointsSucceeded?: number;
  endpointsDiscovered?: number;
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
        {endpointsSucceeded !== undefined && endpointsDiscovered ? <><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-[#d7f06b]" style={{ width: `${Math.min(100, (endpointsSucceeded / endpointsDiscovered) * 100)}%` }} /></div><p className="mt-2 text-[11px] leading-4 text-[#8da0ad]">{endpointsSucceeded} de {endpointsDiscovered} endpoints com resposta</p></> : null}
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
  const [showAmounts, setShowAmounts] = useState(false);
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
      .filter(product => showAmounts ? product.kind === "amount" : product.kind === "fee" || product.kind === "rate")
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
  }, [products, search, bankFilter, categoryFilter, sortKey, showAmounts]);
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
          <button type="button" onClick={() => setShowAmounts(value => !value)} className="h-10 rounded-xl border border-[#dce5df] bg-[#fbfcfb] px-3 text-left text-xs font-bold text-[#506967]">
            {showAmounts ? "Mostrando valores de operação" : "Mostrar valores de operação"}
          </button>
        </div>
      </div>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[900px] text-left">
          <thead className="bg-[#f7faf7]">
            <tr>
              <th className="table-head">Instituição</th>
              <th className="table-head">Produto / modalidade</th>
              <th className="table-head">Tipo</th>
              <th className="table-head">Mínima</th>
              <th className="table-head">Média</th>
              <th className="table-head">Máxima</th>
              <th className="table-head">Condição comercial</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#edf1ee]">
            {isLoading ? Array.from({ length: 5 }, (_, index) => (
              <tr key={`loading-${index}`}>
                {Array.from({ length: 7 }, (_, cell) => <td key={cell} className="px-5 py-5"><div className="h-4 animate-pulse rounded bg-[#edf2ed]" /></td>)}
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
                        <DataStateBadge product={product} />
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
                <td className="table-cell text-xs font-bold text-[#58706c]">{product.kind === "amount" ? "Operação" : product.kind === "fee" ? "Tarifa" : "Taxa"}</td>
                <td className="table-cell font-semibold tabular-nums text-[#667875]">
                  {product.kind === "amount" ? formatValue(product.amountMin, product.unit) : formatValue(product.rateMin, product.unit)}
                </td>
                <td className="table-cell font-extrabold tabular-nums text-[#102236]">
                  {product.kind === "amount" ? "Sem média" : <ValueWithUnit product={product} compact />}
                </td>
                <td className="table-cell font-semibold tabular-nums text-[#667875]">
                  {product.kind === "amount" ? formatValue(product.amountMax, product.unit) : formatValue(product.rateMax, product.unit)}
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
          <p className="mt-3 text-sm font-bold text-[#405a58]">{products.length ? `Nenhum resultado para “${search || "os filtros aplicados"}”` : "Nenhum dado público confirmado para esta vertical. Não usamos estimativas para preencher a tela."}</p>
          {products.length ? <button type="button" onClick={clearFilters} className="mt-4 rounded-xl bg-[#102236] px-4 py-2.5 text-xs font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9bb64a]">Limpar busca e filtros</button> : null}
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

export default function Home() {
  const [vertical, setVertical] = useState<Vertical>("conta");
  const initialParams = typeof window === "undefined" ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const [analysisSegment, setAnalysisSegment] = useState<Segment>((initialParams.get("seg") as Segment) || "PF");
  const [analysisCategory, setAnalysisCategory] = useState(initialParams.get("cat") || "");
  const [analysisMetric, setAnalysisMetric] = useState(initialParams.get("metrica") || "");
  const [analysisBank, setAnalysisBank] = useState(initialParams.get("banco") || "");
  const [view, setView] = useState<ViewMode>("overview");
  const [search, setSearch] = useState("");
  const [bankFilter, setBankFilter] = useState("Todos os bancos");
  const [categoryFilter, setCategoryFilter] = useState("Todas as categorias");
  const [sortKey, setSortKey] = useState<SortKey>("institution");
  const [competitor, setCompetitor] = useState("");
  const [competitorSearch, setCompetitorSearch] = useState("");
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
  const analysisProducts = products.filter(product => (product.segment ?? "nao_informado") === analysisSegment);
  const categoryOrder = ["conta", "cartao", "cheque_especial", "emprestimo", "financiamento", "tarifa_avulsa"];
  const firstAnalysisCategory = analysisCategory || categoryOrder.find(category => analysisProducts.some(product => String(product.category) === category && product.dataState !== "sem_dado")) || String(analysisProducts.find(product => product.dataState !== "sem_dado")?.category ?? "");
  const firstAnalysisMetric = analysisMetric || commercialMetric(analysisProducts.find(product => String(product.category) === firstAnalysisCategory) ?? analysisProducts[0] ?? ({ metricLabel: "" } as FinanceProduct));
  const firstAnalysisBank = analysisBank || analysisProducts.find(product => !product.isSofisa && String(product.category) === firstAnalysisCategory && commercialMetric(product) === firstAnalysisMetric && product.dataState !== "sem_dado")?.institutionCode || "";
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    params.set("seg", analysisSegment);
    if (firstAnalysisCategory) params.set("cat", firstAnalysisCategory); else params.delete("cat");
    if (firstAnalysisMetric) params.set("metrica", firstAnalysisMetric); else params.delete("metrica");
    if (firstAnalysisBank) params.set("banco", firstAnalysisBank); else params.delete("banco");
    window.history.replaceState({}, "", `${window.location.pathname}?${params.toString()}`);
  }, [analysisSegment, firstAnalysisCategory, firstAnalysisMetric, firstAnalysisBank]);
  const availableInstitutions = institutionsFromProducts(products);
  useEffect(() => {
    const sofisa = products.filter(product => product.institutionCode === "sofisa");
    const next = availableInstitutions
      .filter(item => !item.isSofisa)
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      .find(item => pairProducts(sofisa, products.filter(product => product.institutionCode === item.code)).length > 0);
    if ((!competitor || !availableInstitutions.some(item => item.code === competitor)) && next) {
      setCompetitor(next.code);
      setCompetitorSearch(next.name);
    }
  }, [products, competitor, availableInstitutions]);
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
  const comparisonRows = pairProducts(sofisaProducts, competitorProducts);
  const focusProduct = vertical === "conta"
    ? sofisaProducts.find(product => product.kind === "fee" && product.category === "Conta" && product.periodicity === "Mensal" && /manuten|mensalidade/i.test(`${product.product} ${product.detail ?? ""}`))
      ?? sofisaProducts.find(product => product.kind === "fee" && product.category === "Conta")
      ?? sofisaProducts[0]
    : sofisaProducts.find(product => product.kind === "rate") ?? sofisaProducts[0];
  const advantages = comparisonRows.filter(({ left, right }) => {
    if (left.rateAvg === null || right.rateAvg === null || left.dataQuality === "missing" || right.dataQuality === "missing" || left.dataQuality === "illustrative" || right.dataQuality === "illustrative") return false;
    const lowerIsBetter = !(returnMode && left.periodicity.includes("CDI"));
    return lowerIsBetter
      ? left.rateAvg < right.rateAvg
      : left.rateAvg > right.rateAvg;
  }).length;
  const comparableProducts = products.filter(comparableProduct);
  const monitoredBanks = new Set(comparableProducts.map(product => product.institutionCode)).size;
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
        endpointsSucceeded={meta?.endpointsSucceeded}
        endpointsDiscovered={meta?.endpointsDiscovered}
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
          {meta?.source === "unavailable" ? <div role="status" className="mb-5 rounded-xl border border-[#d6a323] bg-[#fef3c7] px-4 py-3 text-sm font-extrabold text-[#3f2a08]">Ainda não há coleta pública confirmada neste ambiente. Valores estimados ou ilustrativos não serão exibidos. Abra “Dados e cobertura” para ver os motivos registrados.</div> : null}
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
                  <span className={cn("h-2 w-2 rounded-full", meta?.source === "public-directory" ? "bg-[#d7f06b]" : "bg-[#f1b84b]")} />{" "}
                  {meta?.source === "public-directory" ? "Monitoramento ativo" : "Aguardando coleta pública"}
                </div>
              </div>
            </div>
          </section>
          <div className="mt-6 space-y-4">
            <GuidedSelector
              products={products}
              segment={analysisSegment}
              category={firstAnalysisCategory}
              metric={firstAnalysisMetric}
              bank={firstAnalysisBank}
              onChange={next => {
                if (next.segment) { setAnalysisSegment(next.segment); setAnalysisCategory(""); setAnalysisMetric(""); setAnalysisBank(""); }
                if (next.category) { setAnalysisCategory(next.category); setAnalysisMetric(""); setAnalysisBank(""); }
                if (next.metric) { setAnalysisMetric(next.metric); setAnalysisBank(""); }
                if (next.bank) setAnalysisBank(next.bank);
              }}
            />
            <CoveragePanel entries={meta?.coverageMatrix} />
            <RankingMetrica products={products} segment={analysisSegment} category={firstAnalysisCategory} metric={firstAnalysisMetric} />
            <Suspense fallback={<div className="h-32 animate-pulse rounded-2xl border border-[#dce5df] bg-white" />}><LazyClaimPanel products={products} /></Suspense>
          </div>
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
              value={comparableProducts.length || "—"}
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
                meta?.source === "public-directory" ? "Público" : meta?.source === "unavailable" ? "Sem coleta" : "Dado legado"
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
                  <div className="section-kicker">Contexto da análise</div>
                  <h2 className="panel-title">Dados públicos por categoria</h2>
                </div>
                <SourcePill
                  source={meta?.source}
                  participants={meta?.participantsCount}
                />
              </div>
              <div className="mt-5 grid gap-5 md:grid-cols-[1fr_220px] md:items-end">
                <div>
                  <p className="max-w-md text-sm leading-6 text-[#647874]">
                    Selecione segmento, categoria e métrica para comparar apenas linhas com unidade, base e periodicidade confirmadas.
                  </p>
                  <Suspense fallback={<div className="mt-5 h-44 animate-pulse rounded-xl border border-[#e3ebe4] bg-[#edf2ed]" />}><LazyMiniBars products={products} vertical={vertical} isLoading={snapshotQuery.isLoading} /></Suspense>
                </div>
                <div className="rounded-2xl bg-[#f1f6f1] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#58706c]">
                      Produto em foco
                    </span>
                    <ArrowUpRight size={15} className="text-[#16803d]" />
                  </div>
                  <div className="mt-6 text-3xl font-black text-[#102236]">
                    {focusProduct && focusProduct.kind !== "amount" ? formatValue(focusProduct.rateAvg, focusProduct.unit) : "Sem dado"}
                  </div>
                  <div className="mt-1 text-xs font-semibold text-[#71837e]">
                    {focusProduct ? commercialProductLabel(focusProduct) : "Produto ainda não disponível"}
                  </div>
                  {(() => {
                    const peers = focusProduct ? products.filter(p => p.category === focusProduct.category && p.unit === focusProduct.unit && p.periodicity === focusProduct.periodicity && p.dataQuality === "valid" && p.rateAvg !== null) : [];
                    const values = peers.map(p => p.rateAvg as number).sort((a,b) => a-b);
                    const median = values.length >= 5 ? values[Math.floor(values.length / 2)] : null;
                    const qualifies = Boolean(focusProduct && median !== null && focusProduct.rateAvg !== null && focusProduct.rateAvg < median);
                    return qualifies ? <div className="mt-5 flex items-center gap-2 text-xs font-bold text-[#315b3c]"><ArrowDownRight size={14} />Abaixo da mediana de {focusProduct.category} ({focusProduct.unit})</div> : null;
                  })()}
                </div>
              </div>
            </div>
            <div className="panel-card flex flex-col justify-between bg-[#d7f06b] !border-[#d7f06b]">
              <div>
                <div className="flex items-center justify-between">
                  <div className="section-kicker !text-[#4b5e2d]">
                    Próxima ação
                  </div>
                  <Sparkles size={18} className="text-[#34441e]" />
                </div>
                <h2 className="mt-5 max-w-xs text-2xl font-black leading-tight tracking-[-0.04em] text-[#102236]">
                  Compare condições públicas antes de decidir.
                </h2>
                <p className="mt-3 max-w-sm text-sm leading-6 text-[#34441e]">
                  Selecione até três concorrentes e compare condições públicas sem misturar PF e PJ.
                </p>
              </div>
              <button
                onClick={() => setView("compare")}
                className="mt-8 inline-flex w-fit items-center gap-2 rounded-xl bg-[#102236] px-4 py-3 text-xs font-extrabold text-white transition hover:bg-[#1b344d]"
              >
                Comparar bancos <ArrowUpRight size={15} />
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
                    : "Sofisa vs. mercado"}
                </h2>
                <p className="mt-2 text-sm text-[#71837e]">
                  {view === "overview"
                    ? "Varredura consolidada de taxas, tarifas e condições públicas."
                    : "Comparação lado a lado de até três concorrentes, com condições incompatíveis fora do ranking."}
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
              <Suspense fallback={<div className="mt-5 h-48 animate-pulse rounded-2xl border border-[#dce5df] bg-white" />}><LazyComparePanel
                products={products}
                vertical={vertical}
                competitor={competitor}
                competitorSearch={competitorSearch}
                returnMode={returnMode}
                onCompetitorSearch={(value: string, code?: string) => {
                  setCompetitorSearch(value);
                  if (code) setCompetitor(code);
                }}
                onReturnMode={setReturnMode}
              />
              </Suspense>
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
