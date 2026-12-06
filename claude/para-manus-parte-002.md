RODADA: 05 — PARTE 2 de 2 (testes, front-end, evidências, validação visual). Continuação de `para-manus-parte-1.md` (regras gerais e entrega valem aqui).

========================
B. TESTES (vitest)
========================
B1 Fixtures: copie as 4 amostras para `projeto/server/__fixtures__/` e leia por caminho relativo (hoje `/home/ubuntu/...`, que só funciona na máquina do Manus).
B2 Asserções obrigatórias (não afrouxe valores para passar; se o resultado diferir, explique em DÚVIDAS):
- periodicidade, com os textos reais das amostras: anuidade do BB → "anual"; `monthlyFee` → "mensal"; "CONTRATACAO/RENOVACAO" → "por contratação"; "Emissão de cheque administrativo" → "por evento"; texto sem pista → "não informada";
- cartões (BB): ANUIDADE → mín 0, máx 238,92, valor representativo ≈126,5 (±0,2, média ponderada), periodicidade anual; Juros rotativo mín ≈2,43 / máx ≈13,01; Juros parcelado ≈10,99;
- contas (Santander): "PADRONIZADO DE SERVICOS IV" mín 0 / máx 57,50 mensal; CHEQUE_ADMINISTRATIVO com representativo 44,40;
- empréstimos (Itaú): cheque especial pré-fixado mín ≈0,28 / máx ≈15,69; a linha FLUTUANTES_CDI também existe (não some por deduplicação) e `indexerMultiplier` = 1;
- investimentos (XP): LCI com CDI = 97,5 "% do CDI"; LCI com IPCA mín 6,8 / máx 7,0 (declarados), base "IPCA + % a.a."; `termBucket` preenchido;
- paginação: resposta simulada com `links.next` em 3 páginas → 3 páginas, `recordsCollected` correto; e um caso com corte pelo limite de páginas → `partial = true`;
- cobertura: linhas de endpoint parcial saem `coverage: "parcial"`;
- campos proibidos (`customers.rate`, `operationRate`, `code`, `interval`) nunca viram valor;
- `labelForType("CONTA_DEPOSITO_A_VISTA")` capitalizado.

========================
C. FRONT-END (nada foi alterado na rodada 04; faça tudo)
========================
C1 Nunca exibir `1_faixa` etc. como unidade ou periodicidade. A faixa aparece só como "valor por faixa (N faixas): mín–máx"; o valor principal é o representativo.
C2 `formatValue` de `%`: duas casas, com a base ("% a.m.", "% a.a.", "% do CDI", "IPCA + %"). Base "não confirmada": mostrar "base não confirmada" e não comparar.
C3 Pareamento (`pairProducts` em `client/src/lib/financeView.ts`): chave = categoria + modalidade + `metricKey` + kind + unidade + base + periodicidade + `indexer`. NÃO use o nome comercial da oferta. Agregue as ofertas do mesmo banco no grupo pela mediana dos representativos e mostre "N ofertas · mín–máx". Linhas `atypical`, `amount`, `base não confirmada` e `coverage parcial` entram neutras (sem selo melhor/pior).
C4 Títulos: `metricLabel` legível + nome da oferta; chip de unidade/periodicidade uma vez só (hoje "R$ 1,00 R$ 1_faixa").
C5 Concorrente padrão e lista: grupo "Principais bancos" primeiro (Itaú, Bradesco, Santander, Banco do Brasil, Caixa, Inter, BTG, XP, C6, Nubank), depois os demais por ordem alfabética. Padrão: o primeiro dos principais com ao menos um par comparável.
C6 "Produto em foco": métrica mais relevante da Sofisa PF com par comparável (mensalidade do pacote, anuidade do cartão, juros do cheque especial/empréstimo); com nome, métrica e periodicidade. Sem candidato, "Sem dado".
C7 "Pulso do mercado": uma métrica por vez (select de categoria + `metricKey`), só representativos `valid`, mesma unidade/base, sem multiplicadores.
C8 Custo anual: mensalidade do pacote ×12 + anuidade como está; mostrar o total e a parte de cada item; periodicidade desconhecida → "Sem dado".
C9 Marca "cobertura parcial (N de M registros)" por banco/categoria quando `coverage = parcial`.
C10 Status do radar: "N endpoints com dado" e "M falharam na última coleta" (sem "37 de 158").
C11 Investimentos: tabela com tipo (LCI/CDB…), indexador, remuneração, aplicação mínima, prazo (`termBucket`), carência (`graceBucket`). "Maior rentabilidade = verde" só entre linhas com mesma base e mesmo indexador.
C12 Bundle: chunk principal em 445,99 kB (136,85 kB gzip). Gere o relatório do visualizador (local, sem commitar a dependência), liste os 10 maiores módulos em `evidencias/rodada-05/bundle.md`, remova dependências não usadas no caminho inicial e separe as pesadas. Meta < 300 kB (gzip < 100 kB); se não atingir, explique módulo a módulo.

========================
D. EVIDÊNCIAS (reais; em `evidencias/rodada-05/`)
========================
D1 `api-json/conta.json` e `investimentos.json`: respostas públicas de `market.snapshot` depois do rebuild.
D2 `resumo-dados.md`: por categoria × `metricLabel`: nº de linhas, instituições, qualidade, periodicidade/base, mín/mediana/máx, cobertura; comparação com a rodada 03.
D3 `sofisa-linhas.csv`: TODAS as linhas da Sofisa (categoria, oferta, métrica, mín/representativo/máx, unidade, base, periodicidade, cobertura, qualidade, `sourcePath`).
D4 `top-instituicoes.csv`: para os 10 bancos principais, linhas por categoria e cobertura (`recordsCollected/totalRecords`), ou o motivo de não haver dado.
D5 `cobertura.md` (A9, A6), `snapshot-tamanho.md` (A12), `mapeamento-campos.md` (com as citações do swagger), `periodicidade-testes.md` (entrada → saída, casos reais).
D6 `cron.md`: expressão do cron, fuso e última execução bem-sucedida (lido do agendador da plataforma). Fortaleza e São Paulo estão ambos em UTC−3; confirme que "06:00" = 09:00 UTC.

========================
E. VALIDAÇÃO VISUAL (no fim, depois do deploy; não foi feita na rodada 04)
========================
E1 UM script Playwright, desktop 1440×900 e mobile 390×844, trechos de elemento em tamanho real. Para o gráfico do pulso, capture o elemento (categoria padrão e depois de `selectOption`). Calcule o hash de cada PNG em `prints/hashes.txt`; arquivos com hash igual invalidam o item (na rodada 03 os prints 01, 05 e 06 eram a mesma imagem).
E2 Prints: topo da home (desktop/mobile), menu mobile aberto/fechado, pulso padrão/alterado, tabela "Todos os bancos" (desktop/mobile), busca "Itaú", busca sem resultado, Sofisa × concorrente padrão, Sofisa × ASA, Sofisa × Bradesco, Investimentos (topo + tabela).
E3 Lighthouse (mobile e desktop) uma vez: Performance, Acessibilidade, Boas práticas, SEO, LCP, TBT, CLS. Antes: desktop 72 / mobile 88; TBT desktop 660 ms.

========================
FORA DESTA RODADA
========================
Aba "Contratações (BC)", visão "Cliente ligou", rankings, selo de defasagem (7 dias), exportar/imprimir: só depois que os dados estiverem corretos e completos.
