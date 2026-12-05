# Periodicidade

Base auditada: `evidencias/rodada-01/api-json/conta.json` e `investimentos.json`. O coletor deriva `periodicity` em `server/openFinance.ts` a partir do caminho/nome do campo observado: anual/ano → `anual`, mensal/mês → `mensal`, CDI → `do CDI`, e demais percentuais anuais/mensais → `a.a.`/`a.m.`. Para valores monetários, a mesma heurística usa anual/mensal; quando não encontra marcador, grava `não informado`.

Contagem observada: `não informado`: 1604, `não se aplica`: 156, `mensal`: 8.

O parecer da Rodada 01 registra 471 de 479 linhas do diretório público como `não informado` (e 8 como `mensal`). Isso ocorre porque o payload/caminho de origem preservado na coleta não contém marcador confiável de periodicidade para a maioria dos campos monetários. Os snapshots entregues preservam apenas o valor normalizado e `detail` (“Dados públicos normalizados”), não o endpoint/campo bruto; portanto não é possível demonstrar, a partir desses arquivos, um exemplo de schema de origem com periodicidade. A conclusão factual é que a periodicidade foi inferida pelo caminho quando havia marcador, não lida de um campo estruturado universal.
