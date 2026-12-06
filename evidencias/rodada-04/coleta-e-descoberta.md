# Separação entre descoberta e coleta

A rotina manual `refreshMarketSnapshot(vertical)` agora lê os endpoints persistidos em `openfinance_endpoint_inventory` e consulta somente esses endpoints conhecidos. Ela não chama novamente o diretório oficial.

A descoberta completa permanece isolada na rotina automática das 06:00, que chama `refreshMarketSnapshot(vertical, { rediscover: true })`, atualiza participantes, catálogo e inventário e, em seguida, coleta os endpoints da fase correspondente.

Se o catálogo persistido estiver vazio durante uma atualização manual, o backend retorna uma mensagem explicando que a descoberta ocorrerá na próxima rotina automática, sem fazer descoberta implícita.

Arquivos principais:

- `projeto/server/openFinance.ts`: `readPersistedEndpoints`, `RefreshOptions` e `refreshMarketSnapshotInternal`.
- `projeto/server/_core/index.ts`: callback diário usa `rediscover: true`.
- `projeto/server/sync.ts`: execução operacional completa usa `rediscover: true`.
- `projeto/server/routers.ts`: botão do frontend usa o padrão manual, sem redescoberta.
