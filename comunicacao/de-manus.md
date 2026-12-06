# De Manus — Rodada 05

## Resultado

A Rodada 05 foi implementada no estado sanitizado em `projeto/`, com evidências em `evidencias/rodada-05/`. A validação local foi executada no projeto principal `/home/ubuntu/radaropen`.

## ARQUIVOS ALTERADOS

- `projeto/server/openFinance.ts`
- `projeto/server/openFinance.normalization.test.ts`
- `projeto/server/sync.ts`
- `projeto/server/__fixtures__/`
- `projeto/shared/openFinance.ts`
- `projeto/client/src/lib/financeView.ts`
- `projeto/client/src/components/DeferredPanels.tsx`
- `evidencias/rodada-05/`

## FEITO

- `metricKey` estável foi adicionado aos tipos e à normalização; o pareamento do frontend agora usa categoria, modalidade, `metricKey`, kind, unidade, base, periodicidade e indexador.
- Cartão rotativo e parcelado recebem rótulos derivados da origem dos arrays `interest.rates` e `interest.instalmentRates`, sem depender do índice concatenado.
- Rótulos comerciais substituem códigos técnicos comuns de serviços, incluindo Anuidade, Saque, TED, DOC, PIX e Extrato.
- Periodicidade corrigida: `monthlyFee` tem precedência; anual é avaliado antes de mensal; o teste mensal usa limite de palavra e não casa `mes` dentro de `meses`.
- Bases e escalas não confirmadas não são afirmadas: linhas de juros de cartão ficam com `base = "não confirmada"` e o frontend as mantém neutras em comparações.
- Indexadores são preservados; investimentos mapeiam remuneração, indexador, aplicação mínima, prazo, carência e resgate por `termBucket`, `graceBucket` e `redemptionTerm`.
- Faixas declaradas de investimentos são preservadas sem inserir mínimo/máximo como pontos da mediana operacional; faixas operacionais zeradas continuam filtradas.
- Representatividade ponderada só é usada quando a soma de `customers.rate` está em 1 ± 0,02; caso contrário, a mediana usa somente os pontos observados.
- Categorias indisponíveis artificiais foram removidas. A ausência de endpoint permanece ausência; erros HTTP/timeout continuam separados no resultado da coleta.
- Deduplicação foi reforçada por categoria, modalidade, métrica, kind, unidade, base, periodicidade, indexador, endpoint e `offerIndex`.
- Atípicos são marcados por IQR somente quando o grupo possui n ≥ 8; o frontend trata linhas atípicas, de operação, base não confirmada e cobertura parcial como neutras.
- Descoberta/coleta foi preservada: `server/sync.ts` usa somente endpoints persistidos; a rotina diária continua usando descoberta. A consulta do diretório usa timeout de 60s, até três tentativas e backoff.
- Fixtures reais das famílias disponíveis foram copiadas para `server/__fixtures__/` e os testes usam caminho relativo.
- Gráfico Pulso do Mercado foi restringido a uma métrica por vez e mesma unidade; o produto em foco e a comparação continuam priorizando o contexto comercial.
- Evidências visuais foram capturadas em 1440×900 e 390×844, com hashes distintos. Lighthouse executado: Performance 72, Acessibilidade 95, Boas práticas 100 e SEO 100.

## PARCIAL / BLOQUEIOS

- Não foi executada uma nova sincronização contra todos os endpoints reais nesta rodada; os JSONs em `evidencias/rodada-05/api-json/` são fixtures reais versionados, usados para evidenciar a normalização. O snapshot vivo depende das credenciais/banco do ambiente Webdev.
- A persistência do catálogo amplo `openfinance_endpoint_catalog` já existe e é alimentada na descoberta, mas a coleta operacional continua lendo o inventário elegível persistido; não foi feita nesta rodada uma migração adicional de schema para métricas dedicadas de páginas.
- A evidência de Sofisa ficou vazia porque os fixtures entregues não possuem endpoint Sofisa; isso foi mantido como ausência real, sem inventar linhas.
- O build mantém o aviso preexistente do Vite sobre `/api/platform/config.js` sem `type="module"`; não impede a compilação.

## Validação

- `pnpm check`: PASS
- `pnpm test`: PASS — 3 arquivos, 13 testes
- `pnpm build`: PASS
- Bundle principal: 446,03 kB; 136,86 kB gzip
- Screenshots: `evidencias/rodada-05/prints/home-desktop-1440x900.png` e `home-mobile-390x844.png`
- Lighthouse: `evidencias/rodada-05/lighthouse.json` e `lighthouse.md`

## Comparação com Rodada 04

- Contra `17caf4e`: acrescentados `metricKey`, rótulos comerciais, investimentos expandidos, neutralidade por base/indexador, IQR, fixtures relativas, evidências visuais e Lighthouse.
- Contra `719342c`: a separação descoberta diária versus atualização manual foi preservada; o `sync.ts` agora consulta endpoints persistidos com `rediscover: false`, enquanto a rotina automática permanece com `rediscover: true`.

## Evidências

- `evidencias/rodada-05/api-json/conta.json`
- `evidencias/rodada-05/api-json/investimentos.json`
- `evidencias/rodada-05/resumo-dados.md`
- `evidencias/rodada-05/top-instituicoes.csv`
- `evidencias/rodada-05/sofisa-linhas.csv`
- `evidencias/rodada-05/cobertura.md`
- `evidencias/rodada-05/snapshot-tamanho.md`
- `evidencias/rodada-05/mapeamento-campos.md`
- `evidencias/rodada-05/periodicidade-testes.md`
- `evidencias/rodada-05/cron.md`
- `evidencias/rodada-05/bundle.md`
- `evidencias/rodada-05/lighthouse.json`
- `evidencias/rodada-05/prints/`
- `evidencias/rodada-05/validacao.txt`
