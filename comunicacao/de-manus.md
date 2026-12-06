# De Manus — Rodada 04

## Resultado

A Rodada 04 foi implementada no projeto ponte em `projeto/` e validada localmente com `pnpm check`, `pnpm test` e `pnpm build`.

## FEITO

- Normalização explícita por família em `server/openFinance.ts`, com `offerName`, `metricLabel`, `kind`, `unit`, `base`, `periodicity`, faixas, média/mediana, `tierCount`, `sourcePath` e cobertura.
- Exclusão de campos proibidos como preço/taxa; `interval` virou somente faixa; multiplicadores de indexador são metadados.
- Testes com os quatro fixtures reais em `server/openFinance.normalization.test.ts`: 13 testes passam.
- Pareamento do frontend atualizado em `client/src/lib/financeView.ts` para categoria, modalidade, métrica, kind, unidade, base e periodicidade; agregação representativa por mediana.
- Coleta com `page-size=100`, next link apenas no mesmo host, no máximo 60 páginas e 90 segundos; páginas boas são preservadas se uma posterior falhar; concorrência reduzida para três workers.
- Famílias sem coleta real não geram categorias indisponíveis artificiais.

## PARCIAL

- Sincronização oficial: conta terminou com 158 endpoints descobertos, 64 sucesso e 94 falhas em `2026-12-06T13:25:17.094Z`. Investimentos não concluíram a nova tentativa por abort durante a consulta do diretório; o snapshot anterior foi preservado com 82 descobertos, 66 sucesso e 16 falhas.
- A cobertura de páginas é carregada no payload combinado, mas o schema `openfinance_payloads` ainda não possui colunas dedicadas para `totalRecords`, `totalPages`, `pagesFetched` e `recordsCollected`.
- O bundle principal permanece em 445,99 kB (136,85 kB gzip), acima da meta.
- Prints Playwright desktop/mobile e Lighthouse não foram produzidos nesta execução.
- O cron permanece com metadado de timezone `America/Fortaleza`; a instrução da rotina pede `America/Sao_Paulo`, mas o CLI disponível não expõe ajuste de timezone.

## Evidências

- `evidencias/rodada-04/resumo-dados.md`
- `evidencias/rodada-04/mapeamento-campos.md`
- `evidencias/rodada-04/validacao.txt`
- `evidencias/rodada-04/bundle.md`
- `evidencias/rodada-04/cron.md`
- `evidencias/rodada-04/api-json/normalizacao-exemplo.json`
- `evidencias/rodada-04/api-json/sincronizacao-2026-12-06.json`
- `evidencias/rodada-04/sofisa-linhas.csv`
- `evidencias/rodada-04/top-instituicoes.csv`
- `evidencias/rodada-04/prints/hashes.txt`

## Validação

`pnpm check`: PASS. `pnpm test`: PASS, 13 testes. `pnpm build`: PASS, com aviso preexistente sobre `config.js` sem `type=module`. A sincronização foi executada sem cooldown; a vertical conta concluiu parcialmente e investimentos preservou o snapshot anterior após abort.
