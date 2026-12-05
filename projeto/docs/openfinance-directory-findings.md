# Evidências do diretório Open Finance

Consulta realizada em 04/12/2026 ao endpoint oficial:

- `https://data.directory.openbankingbrasil.org.br/participants`
- `https://data.directory.openbankingbrasil.org.br/release-notes`
- `https://openfinancebrasil.org.br/2021/05/03/como-realizar-a-publicacao-das-apis-da-fase-1-do-open-banking/`

## Estrutura confirmada

O JSON de participantes retorna `OrganisationName`, `RegistrationNumber`, `AuthorisationServers[]` e, dentro de cada servidor, `ApiResources[]`. Cada recurso informa `ApiFamilyType`, `ApiVersion`, `Status` e `ApiDiscoveryEndpoints[].ApiEndpoint`. As famílias que começam com `opendata-` são as fontes de Dados Abertos usadas pela aplicação.

A Open Finance Brasil informa que a API de participantes é pública, que os endpoints da Fase 1 podem ser consultados nesse JSON e que o conteúdo é atualizado a cada 15 minutos. As notas oficiais também registram que as APIs de Open Data da Fase 4 foram habilitadas em produção e que a interface pública de participantes existe para conferência dos dados.

## Inventário capturado

O arquivo `openfinance-endpoint-inventory.json` contém o inventário completo dos 12 registros institucionais encontrados para os nomes monitorados, com 186 endpoints sem parâmetros de consentimento (`{...}`):

- Fase 1: famílias `opendata-accounts_*`, `opendata-creditcards_*`, `opendata-loans_*`, `opendata-financings_*` e `opendata-unarranged_*`.
- Fase 4A: famílias `opendata-investments_bank-fixed-incomes`, `opendata-investments_credit-fixed-incomes`, `opendata-investments_funds` e `opendata-investments_variable-incomes`, além de títulos do Tesouro quando publicados.

Os registros identificados incluem Banco Sofisa, Itaú Unibanco, Nubank quando disponível no diretório, Bradesco, Banco Inter, BTG Pactual, Banco do Brasil, Santander, Banco XP, Caixa e registros de corretoras/veículos ligados ao grupo Santander. O coletor deduplica por instituição, família e URL para não multiplicar linhas quando há mais de um servidor de autorização.

## Testes de disponibilidade

Foram sondados endpoints reais com timeout de 8 segundos. Sofisa, Itaú, Santander, Banco do Brasil, XP, BTG e Inter retornaram JSON em pelo menos uma família testada. Alguns endpoints retornaram erro de certificado TLS no ambiente de execução; esses casos permanecem registrados como falha individual e não interrompem as demais instituições. A resposta de sucesso segue o envelope de dados abertos com `data`, `links` e, em alguns produtos, `meta`.

## Consequência de implementação

A aplicação não deve manter endpoints bancários fixos no frontend. O backend deve reconsultar o diretório, selecionar somente famílias `opendata-*`, registrar o inventário de endpoints e buscar cada URL elegível individualmente. Respostas por instituição devem ser persistidas somente quando válidas; em erro ou timeout, o último snapshot daquela instituição permanece ativo.
