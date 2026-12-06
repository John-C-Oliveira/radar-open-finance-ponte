RODADA: 05 — PARTE 1 de 2 (dados e backend). Leia também `para-manus-parte-2.md`: as duas formam UMA rodada.

REGRAS
1. FEITO só com diff conferido. Em `de-manus.md` inclua a seção ARQUIVOS ALTERADOS com a saída de `git diff --stat` contra o commit anterior (17caf4e + 719342c) e, para cada item, arquivo e função. Item cujo arquivo não aparece no diff conta como NÃO FEITO. Na rodada 04, o front-end foi dado como atualizado e nenhum arquivo de `client/` mudou.
2. Evidência é dado real (exportado do banco/API publicada), nunca resumo de 1 a 3 linhas.
3. Não invente base, escala nem significado de campo. Confirme no esquema oficial (swagger do Open Finance Brasil), cite o campo e um trecho curto da descrição em `evidencias/rodada-05/mapeamento-campos.md`. Sem confirmação: `base = "não confirmada"`, a linha aparece, mas NÃO entra em comparações.
4. Sem funcionalidade fora da lista. Sem mudar identidade visual. Mantenha o ajuste do usuário (descoberta só na rotina diária e no `sync.ts`; atualização manual lê endpoints gravados).
5. `pnpm check`, `pnpm test`, `pnpm build` passando; resumo em `evidencias/rodada-05/validacao.txt`.
6. Entrega: UM commit `rodada 05: resumo curto` com `projeto/` (sem node_modules, dist, .git, .env, .manus-logs), `comunicacao/de-manus.md` e `evidencias/rodada-05/`.

A1 PERIODICIDADE (`periodicityFromTrigger`)
Bug: "mes" casa dentro de "meses"; a anuidade do BB ("cobrada no máximo uma vez a cada 12 meses") sai "mensal". Reescreva com texto normalizado (sem acento, minúsculas), limites de palavra e esta ORDEM:
1) campo `monthlyFee` → mensal;
2) `\b(12 meses|doze meses|anual|anualmente|anuidade|por ano)\b` → anual;
3) `\b(mensal|mensalmente|por mes|ao mes|cada mes)\b` → mensal (nunca "mes" solto);
4) `\b(contratacao|renovacao|abertura)\b` → por contratação;
5) `\b(evento|por unidade|emissao|saque|transferencia|ted|doc|cheque|ordem)\b` → por evento (sem "cada" solto);
6) senão "não informada".
Guarde o texto bruto em `trigger`.

A2 BASE E ESCALA DAS TAXAS
Remova o "% a.m." e "a.m." fixos. Para cada (família, campo de taxa), cite a descrição do swagger (escala: fração ou percentual; base: ao mês, ao ano etc.). Preencha `base` com o que estiver confirmado. IPCA = "IPCA + % a.a."; pré-fixado de investimento = "% a.a."; CDI = "% do CDI" (confirmar). Inclua `indexer` na chave de pareamento: IPCA+ nunca pareia com pré.

A3 TAXAS: LINHAS, ROTULAGEM E ESTATÍSTICA
- Rotule pela origem do array: `interest.rates` = "Juros rotativo", `interest.instalmentRates` = "Juros parcelado"; `interestRates[]` = "Taxa de juros · <indexador>". Nunca pelo índice da lista concatenada.
- Não descarte indexadores (IPCA, TR, etc.): grave com `indexer` e `base = "indexador + spread"` (não confirmada → fora das comparações), ou conte os descartes em `meta.skippedIndexers`.
- `rateMin/rateMax` = `minimumRate/maximumRate` declarados (fallback: menor/maior taxa por faixa). Valor representativo = média ponderada por `customers.rate` quando a soma estiver em 1 ± 0,02; senão a mediana SÓ das taxas por faixa (não inclua mín/máx na mediana). Registre `valueMethod`.
- Chave de deduplicação em `productsFromPersistedBanks` = produto + categoria + unidade + base + `sourcePath` + `indexer` + endpoint + `offerIndex` (hoje a segunda "Taxa de juros" do mesmo item some).

A4 INVESTIMENTOS
- Faixa: `index.issueRemunerationRate.minimum/maximum` declarados (fallback: `prices[]`); representativo por `prices[]` com a regra da A3.
- Leia `investmentConditions.expirationPeriod` → `termBucket`, `gracePeriod` → `graceBucket`, `redemptionTerm` → `redemptionTerm` (texto), além de `minimumAmount` (amount).
- Nome da oferta sem o indexador duplicado ("LCI · IPCA", não "LCI · IPCA · IPCA").
- Mapeie funds, credit-fixed-incomes, treasure-titles e variable-incomes a partir dos payloads reais em `evidencias/rodada-03/amostras-payload/` (hoje essas famílias não geram linhas). Documente cada campo no mapeamento.

A5 CHAVE CANÔNICA E RÓTULOS
- Crie `metricKey` estável e independente do banco (ex.: `ANUIDADE`, `SAQUE`, `PACOTE_MENSALIDADE`, `JUROS_ROTATIVO`, `JUROS_PARCELADO`, `JUROS_PRE_FIXADO`, `REMUNERACAO_CDI`, `REMUNERACAO_IPCA`), derivada do código do serviço/da métrica, não do nome comercial. Mapeie os códigos de serviço mais comuns (ANUIDADE_*, SAQUE_*, TED_*, DOC_*, PIX_*, EXTRATO_*, PACOTE_*); códigos desconhecidos viram `OUTRO:<code>`.
- `metricLabel` legível (ex.: "Anuidade", "Saque", "Mensalidade do pacote") por dicionário; fallback = código humanizado.
- `labelForType`: a regex tem barras duplicadas e não capitaliza; corrija e teste.

A6 COBERTURA REAL
Guarde por endpoint, do próprio payload: `meta.totalRecords`, `meta.totalPages`, páginas buscadas, registros coletados, `partial` (true se parou por 60 páginas, 90 s, erro, ou páginas buscadas < total) e `reason`. Cada linha herda `coverage: "completo" | "parcial"`. O `meta` do snapshot traz, por instituição × categoria, `recordsCollected/totalRecords`.

A7 QUALIDADE
Restaure o marcador de atípico com regra estatística: dentro de (categoria, `metricKey`, unidade, base/periodicidade), com n ≥ 8, fora de [Q1 − 1,5·IQR, Q3 + 1,5·IQR] → `atypical` e `isOutlier = true`. Sem corte absoluto. `missing` = métrica sem valor.

A8 LINHAS "NÃO DISPONÍVEL"
Remova as categorias "Crédito", "Renda Fixa" e "COE". Gere "dados não disponíveis" só para instituição × família que existe no catálogo, com o motivo: "não publicou" ou "falha: HTTP <status> / timeout" (de `openfinance_payloads.error`/`httpStatus`).

A9 COBERTURA DE BANCOS
`readPersistedEndpoints` lê `openfinance_endpoint_inventory`, que só traz endpoints de instituições reconhecidas por alias (11). Use `openfinance_endpoint_catalog` (selectionStatus = eligible, todos os participantes) como origem dos endpoints a coletar, ou comprove em `evidencias/rodada-05/cobertura.md` que o inventário contém todos os elegíveis. Garanta dado para Itaú, Bradesco, Santander, Banco do Brasil, Caixa, Inter, BTG, XP, C6 e Nubank, ou o motivo documentado por banco (sem endpoint, HTTP x, timeout).

A10 `collectEligibleEndpointCatalog`
Hoje faz uma requisição sem paginação e sobrescreve o payload paginado. Remova ou reimplemente reutilizando `fetchEndpoint` (com paginação). Informe quem chama essa função.

A11 SINCRONIZAÇÃO
- Uma única consulta ao diretório por execução do `sync.ts`/rotina diária, compartilhada entre "conta" e "investimentos" (hoje são duas).
- Timeout 60 s com 3 tentativas e espera crescente. Se a descoberta falhar, use os endpoints gravados e rode `rebuildMarketSnapshotFromPayloads` nas duas verticais (a rodada 04 deixou "investimentos" com a normalização antiga).
- Rode agora o rebuild de "investimentos" e de "conta" com a normalização desta rodada.

A12 TAMANHO DOS SNAPSHOTS
Meça o tamanho (bytes) de cada snapshot e do JSON retornado por `market.snapshot`. Se passar de 12 MB, não grave em silêncio: registre erro visível em `meta`. Reduza o peso por linha (remova `sourceEndpoint` e `detail` redundantes; limite `trigger` a 200 caracteres). Registre os números em `evidencias/rodada-05/snapshot-tamanho.md`.
