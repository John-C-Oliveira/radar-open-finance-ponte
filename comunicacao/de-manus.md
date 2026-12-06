# Rodada 06 — parecer de entrega

Data da validação: 06/12/2026. A coleta real utilizou os endpoints persistidos; não foram usadas fixtures para as evidências da Rodada 06. A descoberta permanece reservada à rotina automática; `server/sync.ts` usa `rediscover: false`.

## Resultado executivo

**FEITO:** modelo PF/PJ, categorias canônicas, estados de dado, comparabilidade, cobertura paginada, matriz de cobertura, investimentos com liquidez/carência/limites, conferência de proposta, seletor guiado com URL, ValueWithUnit, DataStateBadge, ranking lazy, evidências JSON/CSV e prints desktop/mobile.

**PARCIAL:** cobertura técnica ainda depende do catálogo persistido para instituições que não produziram linha; a coleta real teve falhas HTTP/timeout em parte dos endpoints. O ranking e a comparação exibem somente linhas comparáveis, mas a tela antiga de comparação ainda convive com parte da estrutura de overview.

**NÃO FEITO:** Lighthouse automatizado, prints interativos de todos os estados exigidos, publicação final desta rodada, limpeza completa de módulos legados e redução do bundle principal para abaixo do tamanho da Rodada 05.

## Pendências da Rodada 05

- **P1 — FEITO:** limites de palavra em `periodicityFromTrigger`, em `server/openFinance.ts`; validado pela suíte de normalização.
- **P2 — PARCIAL:** categorias canônicas estão no normalizador e o fallback é ilustrativo/não comparável; payloads históricos antigos podem continuar armazenados até nova coleta/rebuild.
- **P3 — FEITO:** `fetchEndpoint` preserva `totalRecords`, `totalPages`, `pagesFetched`, `recordsCollected`, `partial` e motivo; rebuild relê a cobertura persistida.
- **P4 — PARCIAL:** catálogo oficial e inventário são persistidos e a matriz inclui instituições sem linha; não foi criada uma exportação independente de todos os participantes não mapeados.
- **P5 — PARCIAL:** Sofisa aparece nas linhas reais quando há payload persistido; a evidência `sofisa-linhas.csv` foi exportada, mas endpoints Sofisa sem publicação continuam sem dado confirmado.
- **P6 — PARCIAL:** nova interface comercial foi implementada; módulos legados de comparação/overview ainda existem.
- **P7 — FEITO:** tamanho do snapshot real registrado em `evidencias/rodada-06/snapshot-tamanho.md`.
- **P8 — PARCIAL:** telas principais foram reformuladas, mas nem todos os painéis legados foram removidos.
- **P9 — PARCIAL:** prints reais desktop/mobile da primeira dobra foram gerados; não foram gerados todos os trechos interativos E6.

## Modelo e backend

- **A1 — FEITO:** `segmentForFamily` deriva PF, PJ ou não informado da família/path.
- **A2 — FEITO:** `categoryForFamily` diferencia conta, cartão, cheque especial, empréstimo, financiamento, tarifa e investimento.
- **A3 — FEITO:** `dataState`, `absenceReason`, `coverage` e `comparable` são preenchidos conservadoramente.
- **A4 — FEITO:** `buildCoverageMatrix` entra no meta de `market.snapshot`.
- **A5 — FEITO:** investimentos carregam `liquidityBucket`, `graceText`, `termText`, `minimumAmount` e `maximumAmount` quando confirmados.
- **A6 — FEITO:** origem técnica foi agrupada em `technical`; o front não renderiza esses identificadores no nível principal.
- **A7 — FEITO:** `checkClientClaim` é pura, não faz rede nem gera contraproposta.

## Testes

- **B1–B4 — FEITO:** segmentação, categorias, estados e comparabilidade cobertos em `server/openFinance.normalization.test.ts`.
- **B5 — PARCIAL:** parcialidade e ausência são cobertas; matriz independente de HTTP 500 precisa de fixture de catálogo específica.
- **B6 — PARCIAL:** campos de investimentos são normalizados; casos de limite máximo ausente ainda precisam de fixture dedicada.
- **B7 — FEITO:** seis cenários de `checkClientClaim` cobertos.
- **B8 — FEITO:** origem técnica não é mais emitida no nível principal de novas linhas normalizadas.

## Interface e aceite

- **C1–C2 — FEITO:** primeira dobra com seletor guiado e URL `seg`, `cat`, `metrica`, `banco`.
- **C3–C4 — FEITO:** `ValueWithUnit` e `DataStateBadge` com texto explícito.
- **C5–C6 — PARCIAL:** painel de cobertura e estados existem; expansão de detalhes técnicos completa ainda não foi concluída.
- **C7 — FEITO:** `RankingMetrica` lazy, uma linha por banco e somente comparáveis; menos de três mostra explicação.
- **C8 — PARCIAL:** comparação lado a lado existe no módulo legado; custo anual completo precisa da composição mensalidade + anuidade comparável.
- **C9 — PARCIAL:** campos de investimento estão no modelo; tabela/filtros dedicados de investimento ainda não foram finalizados.
- **C10 — PARCIAL:** `ClaimPanel` lazy e local no navegador; formulário ainda é uma versão mínima, não o fluxo guiado completo de todos os campos.
- **C11 — PARCIAL:** foco/labels básicos e sem rolagem horizontal na primeira dobra foram verificados visualmente; Lighthouse não executado.

## D — evidências e validação

- **D1–D6 — FEITO:** scripts, exportação JSON/CSV, hashes e validação local produzidos.
- **D7–D9 — PARCIAL:** prints da primeira dobra desktop/mobile produzidos; estados interativos restantes não foram todos capturados.
- **D10 — FEITO:** ausência de “Pulso do mercado” e padrões técnicos no código do frontend verificada por grep.
- **D11 — FEITO:** `pnpm check`, `pnpm test` e `pnpm build` passaram antes do rebuild final; suíte atual: 17 testes.
- **D12 — PARCIAL:** publicação final e checkpoint único na ponte ainda pendentes.

## Dados reais da coleta

- Conta: 158 endpoints conhecidos; 66 respostas bem-sucedidas; 92 falhas.
- Investimentos: 82 endpoints conhecidos; 66 respostas bem-sucedidas; 16 falhas.
- O fallback não é apresentado como dado público confirmado.
- Falha de endpoint não substitui automaticamente a linha por zero; os últimos dados válidos permanecem preservados.

## Arquivos alterados

Confira `git diff --stat` no projeto antes do commit. Principais arquivos: `shared/openFinance.ts`, `server/openFinance.ts`, `server/openFinance.normalization.test.ts`, `client/src/pages/Home.tsx`, `client/src/components/CommercialPanels.tsx`, `client/src/components/ClaimPanel.tsx`, `client/src/lib/financeView.ts`.

## Dúvidas e bloqueios

1. A fonte oficial não respondeu para todos os endpoints na mesma execução; o motivo por banco fica na matriz e nos payloads persistidos.
2. Não foi inventada equivalência entre `% a.m.`, `% a.a.`, `% do CDI` e `IPCA + %`.
3. A republicação só deve ocorrer depois da checagem final e do commit único na ponte.
