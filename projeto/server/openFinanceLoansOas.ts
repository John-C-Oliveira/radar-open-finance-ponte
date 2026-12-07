type JsonObject = Record<string, unknown>;

const PERSONAL_LOAN_TYPES = new Set([
  "EMPRESTIMO_CREDITO_PESSOAL_CONSIGNADO",
  "EMPRESTIMO_CREDITO_PESSOAL_SEM_CONSIGNACAO",
  "EMPRESTIMO_HOME_EQUITY",
  "EMPRESTIMO_MICROCREDITO_PRODUTIVO_ORIENTADO",
  "EMPRESTIMO_CHEQUE_ESPECIAL",
  "EMPRESTIMO_CONTA_GARANTIDA",
]);
const BUSINESS_LOAN_TYPES = new Set([
  "EMPRESTIMO_MICROCREDITO_PRODUTIVO_ORIENTADO",
  "EMPRESTIMO_CHEQUE_ESPECIAL",
  "EMPRESTIMO_CONTA_GARANTIDA",
  "EMPRESTIMO_CAPITAL_GIRO_PRAZO_VENCIMENTO_ATE_365_DIAS",
  "EMPRESTIMO_CAPITAL_GIRO_PRAZO_VENCIMENTO_SUPERIOR_365_DIAS",
  "EMPRESTIMO_CAPITAL_GIRO_ROTATIVO",
]);
const INDEXERS = new Set([
  "SEM_INDEXADOR_TAXA",
  "PRE_FIXADO",
  "POS_FIXADO_TR_TBF",
  "POS_FIXADO_TJLP",
  "POS_FIXADO_LIBOR",
  "POS_FIXADO_TLP",
  "OUTRAS_TAXAS_POS_FIXADAS",
  "FLUTUANTES_CDI",
  "FLUTUANTES_SELIC",
  "OUTRAS_TAXAS_FLUTUANTES",
  "INDICES_PRECOS_IGPM",
  "INDICES_PRECOS_IPCA",
  "INDICES_PRECOS_IPCC",
  "OUTROS_INDICES_PRECO",
  "CREDITO_RURAL_TCR_PRE",
  "CREDITO_RURAL_TCR_POS",
  "CREDITO_RURAL_TRFC_PRE",
  "CREDITO_RURAL_TRFC_POS",
  "OUTROS_INDEXADORES",
]);
const WARRANTIES = new Set([
  "CESSAO_DIREITOS_CREDITORIOS",
  "CAUCAO",
  "PENHOR",
  "ALIENACAO_FIDUCIARIA",
  "HIPOTECA",
  "OPERACOES_GARANTIDAS_PELO_GOVERNO",
  "OUTRAS_GARANTIAS_NAO_FIDEJUSSORIAS",
  "SEGUROS_ASSEMELHADOS",
  "GARANTIA_FIDEJUSSORIA",
  "BENS_ARRENDADOS",
  "GARANTIAS_INTERNACIONAIS",
  "OPERACOES_GARANTIDAS_OUTRAS_ENTIDADES",
  "ACORDOS_COMPENSACAO",
  "NAO_EXIGE_GARANTIA",
]);
const INTERVALS = new Set(["1_FAIXA", "2_FAIXA", "3_FAIXA", "4_FAIXA"]);
const DECIMAL_6 = /^\d\.\d{6}$/;
const AMOUNT_2 = /^\d{1,9}\.\d{2}$/;

function object(value: unknown): JsonObject | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : null;
}
function isText(value: unknown, maxLength: number) {
  return typeof value === "string" && value.length > 0 && value.length <= maxLength && value.trim() === value;
}
function isDecimal6(value: unknown) {
  return typeof value === "string" && DECIMAL_6.test(value);
}
function isAmount2(value: unknown) {
  return typeof value === "string" && AMOUNT_2.test(value);
}
function isCurrency(value: unknown) {
  return typeof value === "string" && /^\w{3}$/.test(value);
}

/** Validates the OAS 1.1.0 response contract for /personal-loans and /business-loans. */
export function validateOpenDataLoansPage(payload: unknown, family: string): string[] {
  const errors: string[] = [];
  const add = (message: string) => { if (errors.length < 30) errors.push(message); };
  const root = object(payload);
  if (!root) return ["resposta deve ser um objeto JSON"];
  if (!Array.isArray(root.data) || root.data.length < 1) add("data deve ser um array com ao menos um registro");
  if (!object(root.links)) add("links deve ser um objeto");
  const meta = object(root.meta);
  if (!meta) add("meta deve ser um objeto");
  else {
    if (!Number.isInteger(meta.totalRecords)) add("meta.totalRecords deve ser inteiro");
    if (!Number.isInteger(meta.totalPages)) add("meta.totalPages deve ser inteiro");
  }

  const personal = family.toLowerCase().includes("personal-loans");
  const acceptedTypes = personal ? PERSONAL_LOAN_TYPES : BUSINESS_LOAN_TYPES;
  const data = Array.isArray(root.data) ? root.data : [];
  data.forEach((rawItem, dataIndex) => {
    const prefix = `data[${dataIndex}]`;
    const item = object(rawItem);
    if (!item) { add(`${prefix} deve ser um objeto`); return; }
    if (typeof item.type !== "string" || !acceptedTypes.has(item.type)) add(`${prefix}.type fora do enum OAS da família`);
    if (!Array.isArray(item.interestRates) || item.interestRates.length < 1 || item.interestRates.length > 20) add(`${prefix}.interestRates deve conter de 1 a 20 grupos`);
    if (!Array.isArray(item.requiredWarranties) || item.requiredWarranties.length < 1 || item.requiredWarranties.length > 14) add(`${prefix}.requiredWarranties deve conter de 1 a 14 valores`);
    else item.requiredWarranties.forEach((warranty, index) => { if (typeof warranty !== "string" || !WARRANTIES.has(warranty)) add(`${prefix}.requiredWarranties[${index}] fora do enum OAS`); });
    if (!isText(item.termsConditions, 2_000)) add(`${prefix}.termsConditions deve ser texto não vazio de até 2000 caracteres`);

    if (item.participant !== undefined) {
      const participant = object(item.participant);
      if (!participant) add(`${prefix}.participant deve ser um objeto`);
      else {
        if (!isText(participant.brand, 80)) add(`${prefix}.participant.brand inválido`);
        if (!isText(participant.name, 80)) add(`${prefix}.participant.name inválido`);
        if (typeof participant.cnpjNumber !== "string" || !/^[0-9A-Z]{12}\d{2}$/.test(participant.cnpjNumber)) add(`${prefix}.participant.cnpjNumber inválido`);
      }
    }

    const fees = object(item.fees);
    if (item.fees !== undefined && !fees) add(`${prefix}.fees deve ser um objeto`);
    const services = fees?.services;
    if (services !== undefined) {
      if (!Array.isArray(services) || services.length < 1 || services.length > 20) add(`${prefix}.fees.services deve conter de 1 a 20 serviços`);
      else services.forEach((rawService, serviceIndex) => {
        const servicePath = `${prefix}.fees.services[${serviceIndex}]`;
        const service = object(rawService);
        if (!service) { add(`${servicePath} deve ser um objeto`); return; }
        if (!isText(service.name, 250)) add(`${servicePath}.name inválido`);
        if (!isText(service.code, 100)) add(`${servicePath}.code inválido`);
        if (!isText(service.chargingTriggerInfo, 2_000)) add(`${servicePath}.chargingTriggerInfo inválido`);
        if (!Array.isArray(service.prices) || service.prices.length !== 4) add(`${servicePath}.prices deve conter exatamente 4 faixas`);
        else {
          const seenIntervals = new Set<unknown>();
          service.prices.forEach((rawPrice, priceIndex) => {
            const pricePath = `${servicePath}.prices[${priceIndex}]`;
            const price = object(rawPrice);
            if (!price) { add(`${pricePath} deve ser um objeto`); return; }
            if (typeof price.interval !== "string" || !INTERVALS.has(price.interval)) add(`${pricePath}.interval fora do enum OAS`);
            if (seenIntervals.has(price.interval)) add(`${servicePath}.prices tem interval duplicado`);
            seenIntervals.add(price.interval);
            if (!isAmount2(price.value)) add(`${pricePath}.value deve seguir AmountString com 2 casas decimais`);
            if (!isCurrency(price.currency)) add(`${pricePath}.currency deve ter 3 caracteres`);
            const customers = object(price.customers);
            if (!customers || !isDecimal6(customers.rate)) add(`${pricePath}.customers.rate inválido`);
          });
        }
        for (const boundName of ["minimum", "maximum"] as const) {
          const bound = object(service[boundName]);
          if (!bound || !isAmount2(bound.value) || !isCurrency(bound.currency)) add(`${servicePath}.${boundName} inválido`);
        }
      });
    }

    if (Array.isArray(item.interestRates)) item.interestRates.forEach((rawGroup, rateIndex) => {
      const groupPath = `${prefix}.interestRates[${rateIndex}]`;
      const group = object(rawGroup);
      if (!group) { add(`${groupPath} deve ser um objeto`); return; }
      if (typeof group.referentialRateIndexer !== "string" || !INDEXERS.has(group.referentialRateIndexer)) add(`${groupPath}.referentialRateIndexer fora do enum OAS`);
      if (!isDecimal6(group.rate)) add(`${groupPath}.rate deve ter 6 casas decimais`);
      if (!isDecimal6(group.minimumRate)) add(`${groupPath}.minimumRate deve ter 6 casas decimais`);
      if (!isDecimal6(group.maximumRate)) add(`${groupPath}.maximumRate deve ter 6 casas decimais`);
      if (!Array.isArray(group.applications) || group.applications.length !== 4) add(`${groupPath}.applications deve conter exatamente 4 faixas`);
      else {
        const seenIntervals = new Set<unknown>();
        group.applications.forEach((rawApplication, applicationIndex) => {
          const applicationPath = `${groupPath}.applications[${applicationIndex}]`;
          const application = object(rawApplication);
          if (!application) { add(`${applicationPath} deve ser um objeto`); return; }
          if (typeof application.interval !== "string" || !INTERVALS.has(application.interval)) add(`${applicationPath}.interval fora do enum OAS`);
          if (seenIntervals.has(application.interval)) add(`${groupPath}.applications tem interval duplicado`);
          seenIntervals.add(application.interval);
          const indexer = object(application.indexer);
          if (!indexer || !isDecimal6(indexer.rate)) add(`${applicationPath}.indexer.rate inválido`);
          const customers = object(application.customers);
          if (!customers || !isDecimal6(customers.rate)) add(`${applicationPath}.customers.rate inválido`);
        });
      }
    });
  });
  return errors;
}
