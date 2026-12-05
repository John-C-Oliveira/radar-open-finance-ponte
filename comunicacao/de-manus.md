# Rodada 02 — relatório de execução

## LINK PUBLICADO
https://radaropen-bh28njkw.manus.space

## COMMIT DO PROJETO
Base anterior: `7620712`. Alterações validadas na cópia de trabalho e sincronizadas em `projeto/`; o único commit desta rodada é o commit da ponte abaixo.

## ITENS FEITO/PARCIAL/NÃO FEITO

- **A1 — FEITO:** `ComparePanel`, `ComparisonValue` e `MiniBars` extraídos para `client/src/components/DeferredPanels.tsx`; `Home.tsx` usa `lazy()` + `Suspense` com skeletons de altura definida. Bundle principal: `444.00 kB` / gzip `136.23 kB`; novo chunk `DeferredPanels-FYHaoOYd.js`: `16.68 kB` / gzip `4.45 kB`; `NotFound-D58EOdL-.js`: `5.15 kB` / gzip `2.05 kB`.
- **A2 — FEITO:** mediana só aparece com cálculo real e mínimo de 5 linhas `valid` na mesma categoria/unidade/periodicidade; barra usa `endpointsSucceeded / endpointsDiscovered`, com legenda “endpoints com resposta”; “Como ler” removido.
- **A3 — FEITO:** sem `index * 4`; gráfico tem categoria selecionável, mediana por instituição entre linhas `valid`, mesma unidade, escala proporcional e mínimo 4%; sem dado não cria barra e mostra “Sem dado”; título cita categoria/unidade.
- **A4 — FEITO:** contadores usam somente linhas com `rateAvg` não nulo e qualidade diferente de `missing`, `unavailable` e `illustrative`.
- **A5 — FEITO:** pareamento inclui categoria, unidade, periodicidade, família técnica e produto base sem `Oferta N`; não usa posição; `atypical` permanece neutro, sem selo melhor/pior.
- **B1 — PARCIAL:** arquivos criados. O snapshot preservou apenas o agregado de 92 falhas, não motivo, participante e URL brutos; o CSV registra explicitamente essa ausência sem inventar dados.

## EVIDÊNCIAS

- `evidencias/rodada-02/periodicidade.md`: heurística do coletor; o parecer anterior registra 471/479 linhas públicas como `não informado` e 8 como `mensal`. O snapshot não preserva payload/campo bruto.
- `evidencias/rodada-02/valores-altos.csv`: 30 maiores linhas `valid` por `rateAvg`, com origem do snapshot. São valores monetários `R$` normalizados; não é possível classificar com segurança tarifa, limite ou contrato sem o campo bruto.
- `evidencias/rodada-02/endpoints-falhos.csv`: 92 posições correspondentes ao total agregado; motivo/participante/URL marcados como não preservados.
- Há múltiplas ofertas: `· Oferta N` aparece em 1.383 linhas combinadas, incluindo Santander e Safra; “Oferta 2” é uma observação/oferta normalizada, não pareamento por posição.

## VALIDAÇÃO

`pnpm check`: passou.

`pnpm build`: passou. Permaneceu somente o aviso já existente sobre `/api/platform/config.js` sem `type="module"`.

## DÚVIDAS/BLOQUEIOS

A classificação individual dos 92 endpoints falhos (HTTP/erro/timeout), participante e URL não pode ser recuperada dos snapshots entregues; somente o total agregado foi preservado. Para completar esse subitem B1, é necessário um log/export da execução com esses campos.
