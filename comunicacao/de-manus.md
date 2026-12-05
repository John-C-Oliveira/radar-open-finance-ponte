# Rodada 03 — relatório de execução

## LINK PUBLICADO
https://radaropen-bh28njkw.manus.space

Endpoints públicos usados nas evidências:
- Conta: `https://radaropen-bh28njkw.manus.space/api/trpc/market.snapshot?input=%7B%22json%22%3A%7B%22vertical%22%3A%22conta%22%7D%7D`
- Investimentos: `https://radaropen-bh28njkw.manus.space/api/trpc/market.snapshot?input=%7B%22json%22%3A%7B%22vertical%22%3A%22investimentos%22%7D%7D`

## COMMIT DO PROJETO
`d2985da0b3869c8b68e5ddba1cf01168815aa488` — último commit publicado no projeto WebDev. A cópia segura entregue em `projeto/` foi sincronizada a partir desse estado e o diff foi conferido antes da gravação na ponte.

## ITENS FEITO/PARCIAL/NÃO FEITO

### Bloco 1 — coleta e normalização

- **1.1 — FEITO:** 10 amostras reais cortadas por família em `evidencias/rodada-03/amostras-payload/`: accounts, creditcards, loans, financings, unarranged, bank-fixed-incomes, credit-fixed-incomes, funds, treasure-titles e variable-incomes.
- **1.2 — FEITO:** `evidencias/rodada-03/mapeamento-campos.md` documenta caminhos, significado, unidade, periodicidade/base irmã e exemplos.
- **1.3 — FEITO:** `server/openFinance.ts`, funções `familyKind`, `observationForEntry`, `intervalIndex` e `normalizePayload`: tipos `fee`, `rate` e `amount` separados; `amount` não entra em `rateMin/rateAvg/rateMax`; periodicidade usa o objeto irmão `interval`; profundidade de leitura cobre os preços reais aninhados.
- **1.4 — FEITO:** `shared/openFinance.ts`, tipo `FinanceProduct`, e `server/openFinance.ts`, `normalizePayload`/`productsFromPersistedBanks`: `kind`, `family`, `modality`, `sourcePath`, `sourceEndpoint`, `offerIndex` e `detail` legível persistidos também para fallback/indisponível.
- **1.5 — FEITO:** `server/openFinance.ts`, `readPersistedActualProducts` e `productsFromPersistedBanks`: deduplicação inclui família, endpoint e oferta.
- **1.6 — FEITO:** `server/openFinance.ts`, `resolveInstitutionCode`, usa correspondência por limite de palavra; conferência em `mapeamento-instituicoes.csv`.
- **1.7 — FEITO:** rebuild-only executado para as duas verticais a partir dos payloads já gravados, sem nova coleta. Snapshots finais observados em `2026-12-05T21:50:27Z`: conta com 158 descobertos/37 sucesso/121 falhas; investimentos com 82/65/17.
- **1.8 — FEITO:** `server/openFinance.normalization.test.ts`: 4 testes Vitest cobrem amount fora de rate, percentual sem campo semântico, tarifa acima de R$ 2.000 como atípica e intervalo irmão. Total da suíte: 12 testes aprovados.
- **1.9 — FEITO:** `normalizePayload`, `financeView` e `DeferredPanels`: Sem dado, outlier/atípico neutro e nenhuma regra de BC misturada.
- **1.10 — FEITO:** snapshots públicos pós-publicação em `evidencias/rodada-03/api-json/`; `resumo-dados.md` registra antes/depois, categorias, kinds, qualidade, periodicidade e distribuição de valores.

### Bloco 2 — falhas e evidências B1

- **2.1 — FEITO:** `endpoints-falhos.csv` contém 120 tentativas `failed/timeout` e 808 payloads com erro, com participante, código, fase, família, endpoint sem credenciais, HTTP, mensagem, status e data; `endpoints-falhos-resumo.md` resume por motivo, fase e participante.
- **2.2 — FEITO:** `periodicidade.md` explica o campo irmão e a causa da perda anterior.
- **2.3 — FEITO:** `valores-altos.csv` contém 269 linhas pós-reescrita com `kind`, `sourcePath` e classificação; as 30 linhas históricas da rodada anterior estão marcadas como `ANTES`, `legado-sem-kind` e “não verificável antes da reescrita”, sem inventar origem.
- **2.4 — PARCIAL:** `snapshots-e-cron.md` registra os seis últimos snapshots observados e identifica a última execução bem-sucedida verificável. O horário específico do cron diário não está persistido nas tabelas exportadas; não foi inventado.

### Bloco 3 — interface e comparação

- **3.1 — FEITO:** `client/src/lib/financeView.ts`, `pairProducts`, agrega por categoria, modalidade, família, unidade, periodicidade, kind e produto-base; ofertas são agregadas por mediana, com quantidade/faixa; amount e atypical permanecem neutros.
- **3.2 — FEITO:** `financeView.ts`, `annualizedCost`, só calcula tarifa R$ mensal/anual; por evento e desconhecida mostram “Sem dado”.
- **3.3 — FEITO:** `client/src/components/DeferredPanels.tsx`, `MiniBars`, usa `selected` separado, somente fee/rate, mesma unidade e linhas valid.
- **3.4 — FEITO:** `client/src/pages/Home.tsx`, seleção de `focusProduct`, prioriza tarifa fee da Conta Sofisa PF mensal quando existente; mediana exige grupo compatível e pelo menos 5 linhas valid.
- **3.5 — FEITO:** `Home.tsx`/`ComparePanel`, concorrente padrão é o primeiro por nome com par comparável; não há Nubank fixo. A validação visual capturou Sofisa × ASA.
- **3.5b — FEITO:** `ComparePanel` só mostra o seletor de rentabilidade na vertical de investimentos quando há concorrentes comparáveis; com dados rate presentes, o seletor aparece.
- **3.6 — FEITO:** `Home.tsx` não contém as cópias mortas antigas; funções compartilhadas estão em `client/src/lib/financeView.ts`; botão “Como ler” não foi mantido.
- **3.7 — PARCIAL:** `bundle.md` registra o resultado real. O chunk principal ficou em 445,99 kB / 136,85 kB gzip, acima da meta de 300 kB / 100 kB gzip; a separação de `DeferredPanels` foi mantida, mas reduzir mais exigiria mudança estrutural fora do escopo desta rodada.
- **3.6c — FEITO:** tabela com coluna Tipo, filtro padrão de tarifas/taxas, alternador de valores de operação e valores amount fora da média/medianas.

### Bloco 4 — validação visual e desempenho

- **4.1 — FEITO:** uma execução Playwright gerou 13 PNGs em `evidencias/rodada-03/prints/`, com desktop 1440×900 e mobile 390×844: topo, menu aberto/fechado, pulso padrão/alterado, tabelas desktop/mobile, busca Itaú, busca sem resultado, comparação padrão, Sofisa × ASA e investimentos.
- **4.2 — FEITO:** `lighthouse.md`: desktop Performance 72, Acessibilidade 96, Boas práticas 100, SEO 100, LCP 1,0 s, TBT 660 ms, CLS 0; mobile 88, 95, 100, 100, LCP 1,0 s, TBT 480 ms, CLS 0.
- **4.3 — FEITO:** `prints/console-errors.txt` registra nenhum erro de console capturado.

## EVIDÊNCIAS

- Código seguro: `projeto/`, sem `.env`, `node_modules`, `dist`, `.git`, `.manus-logs` ou logs.
- Validação: `validacao.txt`.
- Normalização: `mapeamento-campos.md`, `periodicidade.md`, `amostras-payload/`.
- Dados públicos: `api-json/conta.json`, `api-json/investimentos.json`, `resumo-dados.md`.
- Falhas: `endpoints-falhos.csv`, `endpoints-falhos-resumo.md`.
- Instituições: `mapeamento-instituicoes.csv`.
- Valores altos: `valores-altos.csv`.
- Visual/performance: `prints/`, `lighthouse.md`, `bundle.md`.

## DÚVIDAS/BLOQUEIOS

1. O horário nominal da execução diária do cron não está registrado nas tabelas consultadas; só é verificável a execução final dos snapshots em `2026-12-05T21:50:27Z`.
2. A meta de bundle não foi atingida: 445,99 kB / 136,85 kB gzip no chunk principal. Isso está explicitado em `bundle.md`.
3. O parecer desta rodada não inclui Contratações BC, Cliente ligou, rankings, selo de defasagem, exportação ou impressão, conforme o escopo “fora desta rodada”.
