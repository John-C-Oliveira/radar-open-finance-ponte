RODADA: 06 (pacote único, 2 arquivos). Esta é a rodada de UX comercial e segmentação.

Leia, NESTA ORDEM, na pasta `claude/`:
1. `rodada-06-parte-1-dados.md` (modelo de dados, backend, testes)
2. `rodada-06-parte-2-front.md` (interface, aceite, evidências)

Execute tudo como UMA rodada e responda em `comunicacao/de-manus.md`. Um único commit no final: `rodada 06: resumo curto`.

PRÉ-CONDIÇÃO: FECHAR AS PENDÊNCIAS DA RODADA 05 (faça isto ANTES do resto; a rodada 06 depende disso)
O QA conferiu o commit `224f1c8` (rodada 05). `pnpm check` e `pnpm test` (13) passam, mas estes itens estão PENDENTES ou incorretos e valem como parte desta rodada:
P1 PERIODICIDADE (`periodicityFromTrigger`): a regra de "por evento" ainda usa trechos sem limite de palavra (`cada`, `ted`, `doc`, `cheque`, `ordem` casam dentro de outras palavras, ex.: "limitado", "documento"). Use `\b...\b` em todas as alternativas, remova "cada" solto e acrescente testes com esses textos.
P2 SINCRONIZAÇÃO REAL (A11): não foi feita. Rode a coleta real (endpoints persistidos) e o `rebuildMarketSnapshotFromPayloads` das DUAS verticais (conta e investimentos) com a normalização atual. As evidências da rodada 05 vieram de fixtures; nesta rodada as evidências vêm do snapshot real publicado.
P3 COBERTURA REAL (A6): `totalPages` ainda guarda as páginas buscadas e `partial` só é true com erro. Leia `meta.totalRecords`/`meta.totalPages` do payload e marque `partial` também quando parar por limite de 60 páginas, por 90 s ou quando páginas buscadas < total. Cada linha herda a cobertura do seu endpoint.
P4 COBERTURA DE BANCOS (A9) e `collectEligibleEndpointCatalog` (A10): nenhum dos dois foi tratado (`cobertura.md` tem 5 linhas e não responde). A coleta deve partir do catálogo elegível (`openfinance_endpoint_catalog`, todos os participantes) ou comprovar com dados que o inventário contém todos os elegíveis; `collectEligibleEndpointCatalog` deve ser removida ou usar `fetchEndpoint` com paginação. Entregue dado (ou o motivo por banco) para Itaú, Bradesco, Santander, Banco do Brasil, Caixa, Inter, BTG, XP, C6, Nubank e Sofisa.
P5 SOFISA SEM EVIDÊNCIA: `sofisa-linhas.csv` saiu com 1 linha de cabeçalho. A Sofisa é o banco de referência do produto: sem linhas dela o Radar não cumpre o objetivo. Investigue por que o endpoint dela não aparece no inventário (alias, descoberta, falha) e corrija; se ela realmente não publica, registre o motivo com dado.
P6 CATEGORIAS ARTIFICIAIS (A8): o código ainda devolve "Renda Fixa" e "COE" por padrão em `server/openFinance.ts` (por volta da linha 289). Garanta que uma categoria só existe quando há endpoint/dado real ou um registro explícito de ausência com motivo.
P7 SNAPSHOT (A12): meça o tamanho real do snapshot e do JSON de `market.snapshot` publicado (não de fixtures) e registre em `snapshot-tamanho.md`.
P8 FRONT-END (C1 a C12 da rodada 05): só 2 arquivos de `client/` mudaram (`financeView.ts`, `DeferredPanels.tsx`). A tela ainda mostra dezenas de linhas repetidas "Cartões — Pessoa física · Oferta N" e linhas só com "—". Todo o front da rodada 05 que não foi feito é absorvido pelo front desta rodada (parte 2); não o declare FEITO sem diff.
P9 EVIDÊNCIA VISUAL: os prints da rodada 05 são a página inteira reduzida (2 arquivos). Nesta rodada, só trechos de elemento em tamanho real, conforme a parte 2 (E6).
Liste no `de-manus.md`, para P1 a P9, FEITO/PARCIAL/NÃO FEITO com arquivo e função (git diff).
Pendências da rodada 05 confirmadas pelo QA no commit `224f1c8` (faça-as PRIMEIRO, com os critérios dos arquivos da rodada 05):
- P1 `periodicityFromTrigger` (server/openFinance.ts): "cada", "ted", "doc", "cheque", "ordem", "saque" ainda sem limite de palavra (`\b`); corrija e teste com textos reais.
- P2 A8: as categorias "Crédito", "Renda Fixa" e "COE" ainda são geradas como linhas vazias ("—") na tabela; remova e use apenas "sem dado" com motivo por instituição × família do catálogo.
- P3 A6: cobertura real por endpoint (`meta.totalRecords`, `meta.totalPages` da API, páginas buscadas, registros coletados, `partial` + `reason`); hoje `totalPages` guarda só as páginas buscadas.
- P4 A9/A10: use `openfinance_endpoint_catalog` (todos os participantes elegíveis) ou comprove em `cobertura.md` que o inventário já os contém; remova ou reimplemente `collectEligibleEndpointCatalog` com paginação.
- P5 A11: rode agora o rebuild de "conta" e "investimentos" no ambiente com banco real (não fixtures) e gere as evidências a partir do snapshot vivo, incluindo TODAS as linhas da Sofisa (`sofisa-linhas.csv` está com 1 linha).
- P6 Front-end da parte 002 da rodada 05 (C1–C12): `Home.tsx` não foi alterado; o diff de `financeView.ts` tem 2 linhas. Itens C1 a C11 contam como NÃO FEITO até aparecerem no diff. A rodada 06 substitui parte deles (banner, gráfico, cards, investimentos); implemente a versão da rodada 06 e não a anterior quando houver conflito.
- P7 Evidências visuais: prints por TRECHOS em tamanho real (a lista da rodada 05/06), não página inteira reduzida; `bundle.md` com os 10 maiores módulos; bundle principal ainda em 446 kB (meta rodada 05: < 300 kB; explique módulo a módulo se não atingir).

CONTEXTO
O Radar será usado por gerentes comerciais (primeiro cliente: Banco Sofisa) durante a conversa com o cliente. O usuário precisa saber, sem interpretar sozinho: categoria, PF/PJ, unidade, periodicidade, base, indexador, carência, liquidez, cobertura, data e origem. O Open Finance traz condições públicas e padrão; ofertas personalizadas podem não aparecer. O Radar nunca afirma que a proposta de um cliente é falsa: classifica como dentro do público, melhor que o público ou não verificável.

REGRAS GERAIS (valem para os dois arquivos)
1. FEITO só com diff conferido. Em `de-manus.md`, inclua ARQUIVOS ALTERADOS (`git diff --stat` contra o commit anterior) e, para cada item, arquivo e função/componente. Item sem arquivo no diff = NÃO FEITO.
2. Evidência é dado real (do banco/API publicada ou de execução real), nunca resumo de 1 a 3 linhas.
3. Não invente base, escala, validade ou significado de campo. Sem confirmação no esquema oficial: grave "não informado"/"não confirmada" e a linha NÃO entra em comparação.
4. Sem funcionalidade fora da lista. Sem mudar a identidade visual (cores, tipografia, logo).
5. FORA DESTA RODADA: aba "Contratações (BC)", contraproposta automática, ranking global de "melhor banco", exportar/imprimir.
6. `pnpm check`, `pnpm test` e `pnpm build` passando. Resumo em `evidencias/rodada-06/validacao.txt`.
7. Mantenha o ajuste do usuário: descoberta só na rotina diária e no `sync.ts`; atualização manual lê endpoints gravados.
8. Não grave senhas, tokens, `.env`, `node_modules`, `dist`, `.git`, `.manus-logs`.
9. Dúvida de interpretação: escolha a opção mais conservadora (mostrar "Sem dado"/"Não comparável") e registre em DÚVIDAS.
