# Parecer do QA — Rodada 04

Base: commit `17caf4e` (rodada 04), commit `719342c` (ajuste da descoberta, feito pelo usuário), `server/openFinance.ts`, `openFinance.normalization.test.ts`, `drizzle/schema.ts`, `evidencias/rodada-04/*`.

## Veredito
APROVADO PARCIALMENTE. O backend novo (uma linha por métrica, faixa como faixa, `customers.rate` como peso, paginação, rediscover separado) é um avanço real. Mas há erros de dado confirmados, o front-end não foi tocado e as evidências são resumos de 1 a 3 linhas.

## O que está bom
- Normalização por métrica com `offerName`, `metricLabel`, `base`, `tier`, `trigger`, `valueMethod`; taxas ×100.
- Campos proibidos (`customers.rate`, `operationRate`, `code`, `interval`) não viram preço; multiplicador de indexador vira metadado.
- Paginação com `links.next` no mesmo host, 100 por página, 60 páginas, 90 s, páginas boas preservadas; 3 workers.
- Ajuste do usuário (commit `719342c`): atualização manual lê endpoints já gravados; a descoberta fica só na rotina diária (06:00) e no `sync.ts`. Está correto e coerente com o que eu pedi para conferir.
- Fuso do cron: Fortaleza e São Paulo estão ambos em UTC−3 (sem horário de verão). O aviso do Manus não afeta o horário das 06:00.

## 1. Relatório do Manus não confere com o commit
- Disse que atualizou o pareamento em `client/src/lib/financeView.ts`. O commit `17caf4e` não altera nenhum arquivo de `client/`. `financeView.ts` tem o mesmo SHA da rodada 03. O Bloco 2 inteiro (front) não foi feito, e o relatório não diz isso.
- Disse que famílias sem coleta real não geram categorias indisponíveis. O código ainda gera "Crédito", "Renda Fixa" e "COE · dados não disponíveis" para todo banco.
- Evidências: `resumo-dados.md` tem 3 linhas, `sofisa-linhas.csv` tem 1 linha ("fixture/cache dependent"), `top-instituicoes.csv` lista 5 bancos sem dado, `normalizacao-exemplo.json` e `hashes.txt` são de 1 linha. Nada do que foi pedido (tabelas por categoria, cobertura, todas as linhas da Sofisa, 10 principais bancos).
- O mapeamento de campos não cita o esquema oficial (regra 2 da rodada) e afirma "a.m." para pré-fixado sem confirmação.

## 2. Erros de dado confirmados no código
1. **Periodicidade errada.** A regex usa "mes" como trecho: "uma vez a cada 12 meses" vira **mensal**. Testei com o texto real da anuidade do BB: resultado `mensal`. O custo anual multiplicaria a anuidade por 12. "cada", "ted", "doc" também casam dentro de outras palavras.
2. **Base não confirmada, escrita como fato.** Pré-fixado = "% a.m." e periodicidade "a.m." fixos no código; IPCA aparece como "% a.a." (é "IPCA + x% a.a."), o que mistura IPCA+ com pré-fixado.
3. **Perda de linhas por deduplicação.** A chave de `productsFromPersistedBanks` não inclui indexador nem `sourcePath`: "Taxa de juros" pré-fixada e "Taxa de juros" flutuante do mesmo item colidem, e a segunda some.
4. **Rótulo errado nos cartões.** Os arrays `rates` e `instalmentRates` são concatenados e o índice 0 vira "Juros rotativo"; se `rates` estiver vazio, o primeiro parcelado é rotulado como rotativo. Indexadores diferentes de PRÉ/CDI (IPCA, TR…) são descartados sem registro.
5. **Estatística da taxa distorcida.** Mín e máx entram como pontos extras na mediana da taxa representativa.
6. **Investimentos:** faixa de remuneração calculada pelos `prices[].value` (>0), não pelos `minimum/maximum` declarados (XP: 6,8–6,9 em vez de 6,8–7,0; o teste foi afrouxado para 6,9). `expirationPeriod`, `gracePeriod` e `redemptionTerm` não são lidos (sem prazo/carência). Fundos, renda fixa de crédito, tesouro e renda variável não têm mapeamento próprio e deixaram de gerar linhas. O nome repete o indexador ("LCI · IPCA · IPCA").
7. **Cobertura inventada.** `coverage: "completo"` fixo em toda linha; parcial só quando há erro (corte por 60 páginas ou 90 s não conta); `totalPages` guarda as páginas buscadas, não o `meta.totalPages` da API. `isOutlier` é sempre `false` e a regra estatística de atípicos (1.5) não foi feita; sumiu o selo.
8. **Rótulo de serviço bruto** ("ANUIDADE_DIFERENCIADA"); `labelForType` tem regex com barras duplicadas e não capitaliza ("conta poupanca x").
9. **Pareamento entre bancos impossível:** `baseOffer` é o nome comercial do banco (ex.: "OUROCARD EMPRESARIAL VISA · VISA · Anuidade"). Dois bancos quase nunca coincidem.
10. **`collectEligibleEndpointCatalog`** ainda faz uma única requisição (sem paginação) e grava por cima do payload paginado.
11. **Cobertura de bancos:** o refresh agora lê `openfinance_endpoint_inventory`, que só contém endpoints de instituições reconhecidas pelo alias (11). O catálogo (todos os participantes) não é usado. Só Sofisa, Itaú, Santander, BB e XP aparecem no CSV do Manus; Bradesco, Caixa, Inter, BTG, C6 e Nubank não.
12. **Investimentos não foi reprocessado:** a descoberta abortou (30 s) e o snapshot continua com a normalização antiga. O `sync.ts` faz descoberta duas vezes, uma por vertical.
13. **Tamanho:** os snapshots vão inteiros para uma coluna `mediumtext` (16 MB) e para o navegador. Com uma linha por métrica e a paginação, isso cresce muito; falha de gravação só gera aviso no log.
14. **Testes:** o caminho das fixtures é `/home/ubuntu/...` (só roda na máquina do Manus). Faltam: anuidade `anual` e ≈126,5; rotativo 2,43–13,01; parcelado 10,99; cheque administrativo 44,40; XP 97,5 % do CDI; paginação; textos reais de periodicidade.

## 3. Front-end (não alterado)
Seguem os problemas do parecer 03: "1_faixa" na tela, `%` sem escala e sem base, concorrente padrão em ordem alfabética, produto em foco sem sentido, comparação sem métrica canônica, 3 prints repetidos, bundle em 445,99 kB, Lighthouse desktop 72.
