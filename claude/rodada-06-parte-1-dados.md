RODADA 06 — PARTE 1 de 2: MODELO DE DADOS, BACKEND E TESTES
(regras gerais e entrega: `comunicacao/para-manus.md`)

A1 SEGMENTO PF/PJ
- Novo campo `segment`: "PF" | "PJ" | "nao_informado".
- Derive da FAMÍLIA/PATH do endpoint de origem (ex.: personal-accounts vs business-accounts, personal-credit-cards vs business-credit-cards, personal-loans vs business-loans, financings pessoa física vs jurídica, unarranged-account-overdraft pessoal vs empresarial), nunca do nome comercial da oferta.
- Se o payload não distinguir, `nao_informado`. Investimentos: `segment = "nao_aplicavel"` a menos que o payload declare. Documente em `evidencias/rodada-06/mapeamento-segmento.md` cada família → segmento, com o campo/trecho do esquema oficial.

A2 CATEGORIA COMERCIAL
- Campo `category`: conta | cartao | cheque_especial | emprestimo | financiamento | tarifa_avulsa | investimento. Em investimento, `investmentType`: CDB | LCI | LCA | LC | tesouro | fundo | renda_variavel | outro.
- Derive da família do endpoint e do tipo da oferta. Cheque especial, empréstimo e financiamento são categorias DISTINTAS. Tarifa avulsa = serviços cobrados por evento (saque, TED, extrato etc.).
- Poupança: só crie linha se existir endpoint/payload real; senão ela não aparece (ver A4).

A3 ESTADO DO DADO
- Campo `dataState`: "confirmado" | "parcial" | "desatualizado" | "ilustrativo" | "sem_dado".
  - confirmado: valor + unidade + base + periodicidade confirmados, `coverage = "completo"`, coleta com até 7 dias.
  - parcial: `coverage = "parcial"`.
  - desatualizado: coleta com mais de 7 dias (use a data da última coleta boa daquela linha).
  - ilustrativo: vindo de fallback.
  - sem_dado: sem valor. Obrigatório `absenceReason`: "nao_publicado" | "falha_coleta" | "nao_aplicavel" | "nao_coletado" (e `absenceDetail` com HTTP/timeout quando houver).
- Campo `comparable` (boolean): true somente se `dataState = confirmado` E unidade, base, periodicidade e segmento conhecidos (segmento ≠ nao_informado) e `base` ≠ "não confirmada". Todo selo melhor/pior depende de `comparable`.
- Mantenha `isOutlier` da rodada 05; linha atípica tem `comparable = false`.

A4 MATRIZ DE COBERTURA
- No `meta` de `market.snapshot`, `coverageMatrix`: lista de {institution, category, segment, state: "com_dado" | "parcial" | "sem_dado" | "falha", recordsCollected, totalRecords, reason}.
- Origem: resultados reais da coleta por endpoint (catálogo elegível × resultado). Instituição × categoria que existe no catálogo mas não gerou linha = "sem_dado" com motivo. Instituição × categoria que NÃO existe no catálogo = "sem_dado/nao_publicado". Nunca gere linha de dado para quem não publicou.

A5 INVESTIMENTOS: LIQUIDEZ E LIMITES
- Campos: `liquidityBucket` ("diaria" | "com_carencia" | "no_vencimento" | "nao_informada"), `graceText` (texto da carência), `termText` (prazo), `minimumAmount`, `maximumAmount` (limite de aplicação).
- Derive de `gracePeriod`, `expirationPeriod`, `redemptionTerm`, `minimumAmount` e do campo de valor máximo SE existir no esquema (confirme e cite). Sem campo: "não informado", nunca zero.
- Remuneração em `% do CDI` e em `IPCA + %`/`% a.a.` sempre com `indexer` e `base`; CDI e pré-fixado nunca no mesmo grupo de comparação.

A6 DADOS TÉCNICOS FORA DA INTERFACE PRINCIPAL
- Agrupe `sourcePath`, `sourceEndpoint`, família técnica, `serviceCode`, `trigger` bruto em `technical: {...}` (mesmo conteúdo, nova estrutura). Os campos de nível superior ficam só com o que a interface principal usa: nome comercial, `metricLabel`, valor, unidade, base, periodicidade, segmento, categoria, estado, cobertura, data.
- Limite o tamanho por linha (rodada 05, A12) e registre o tamanho final do snapshot em `evidencias/rodada-06/snapshot-tamanho.md`.

A7 CONFERÊNCIA DE PROPOSTA (lógica pura e testável)
- Função em `shared/` (ex.: `checkClientClaim(claim, offers)`), sem rede. Entrada: {institution, segment, category, metricKey, value, unit, base, periodicity, indexer?, graceMonths?, limit?}. Saída: {verdict, reasons[], publicRange, sofisaValue}.
- `verdict`:
  - "dentro_do_publico": valor informado entre o mín e o máx PÚBLICOS confirmados da mesma (instituição, categoria, segmento, métrica, unidade, base, periodicidade).
  - "melhor_que_o_publico": mais favorável ao cliente que o limite público (taxa/tarifa menor, remuneração maior).
  - "pior_que_o_publico": menos favorável.
  - "nao_verificavel": QUALQUER um destes: sem linha `comparable` para o banco; unidade, base, periodicidade, indexador ou segmento diferentes ou não informados; valor sem unidade; linha parcial/desatualizada/ilustrativa. Nesse caso `reasons` lista a causa em português.
- Não converta unidades automaticamente (mensal↔anual, % ↔ % do CDI). Se diferentes, `nao_verificavel` com a razão.
- A função NÃO gera texto de contraproposta. Retorna também `sofisaValue` somente quando a linha da Sofisa for `comparable`.

B TESTES (vitest; fixtures por caminho relativo em `projeto/server/__fixtures__/`)
B1 Segmento: família pessoal → PF, empresarial → PJ, sem pista → nao_informado; o nome comercial NÃO altera o resultado.
B2 Categoria: cheque especial, empréstimo e financiamento resultam em categorias distintas.
B3 Estado: confirmado (completo e recente), parcial, desatualizado (coleta > 7 dias), ilustrativo (fallback), sem_dado com cada `absenceReason`.
B4 `comparable`: false para base "não confirmada", segmento nao_informado, parcial, desatualizado, ilustrativo, atípico; true no caso completo.
B5 Matriz de cobertura: banco sem endpoint → sem_dado/nao_publicado; endpoint com HTTP 500 → falha com `absenceDetail`; paginação cortada → parcial.
B6 Investimentos: CDB com carência → `liquidityBucket = com_carencia` e `graceText`; sem campo de carência → nao_informada; limite máximo ausente → "não informado".
B7 `checkClientClaim`, casos obrigatórios (valores de entrada de teste, NÃO fatos):
  a) cliente diz empréstimo PF "5% a.m." e a linha pública confirmada do banco é "% a.a." → nao_verificavel (unidade/periodicidade diferentes);
  b) CDB "130% do CDI" e linha pública confirmada em "% do CDI" com faixa que contém 130 → dentro_do_publico;
  c) valor mais favorável que o limite público → melhor_que_o_publico;
  d) banco sem linha confirmada → nao_verificavel;
  e) poupança "1,5% a.m." sem linha de poupança no dado → nao_verificavel com motivo "sem dado publicado";
  f) segmento PJ na linha e PF na alegação → nao_verificavel.
B8 Nenhuma saída do backend para a interface principal contém identificadores técnicos (`opendata-`, nomes de endpoint) nos campos de nível superior.
