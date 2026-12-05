# Mapeamento explícito de campos — Rodada 03

O coletor passou a classificar por caminhos semânticos de cada família; não existe mais conversão genérica de qualquer `value`, `amount` ou `price` para tarifa.

| Família Open Finance | Caminho real observado | Significado | Tipo/unidade | Periodicidade/base irmã | Exemplo |
|---|---|---|---|---|---|
| accounts | `fees.services[].prices[].value` | preço de serviço/tarifa | `fee`, R$ | `fees.services[].prices[].interval` | 12 MONTH |
| accounts | `fees.services[].minimum` / `maximum` | limites da tarifa do serviço | `fee`, R$ | intervalo do item de preço | 0 / 25 |
| accounts | `interestRates[].rate` | taxa de juros | `rate`, % | intervalo/base do item | 1.99 a.a. |
| creditcards | `fees.*.prices[].value` | tarifa de cartão | `fee`, R$ | `interval` do preço | 15 MONTH |
| creditcards | `interestRates[].rate` | juros do cartão | `rate`, % | base/interval do item | 8.5 a.m. |
| loans | `interestRates[].rate` | taxa de empréstimo | `rate`, % | período/base declarada | 2.1 a.m. |
| financings | `interestRates[].rate` | taxa de financiamento | `rate`, % | período/base declarada | 1.49 a.m. |
| unarranged | `interestRates[].rate` | taxa de cheque especial | `rate`, % | período/base declarada | 7.49 a.m. |
| bank-fixed-incomes | `index.issueRemunerationRate.prices[].value` | remuneração de renda fixa bancária | `rate`, % | `prices[].interval` e base | 112 % CDI |
| bank-fixed-incomes | `generalConditions.minimumAmount` / `maximumAmount` | ticket/aporte mínimo e máximo | `amount`, R$ | não se aplica | 100 / 1000000 |
| credit-fixed-incomes | `issueRemunerationRate.prices[].value` | remuneração do título | `rate`, % | `interval`/base | 105 % CDI |
| credit-fixed-incomes | `generalConditions.minimumAmount` | aplicação mínima | `amount`, R$ | não se aplica | 1000 |
| funds | taxas `managementFee`/`performanceFee` | taxa de administração/performance | `rate` ou `fee` conforme o campo semântico | base declarada | 0.35 a.a. |
| funds | `generalConditions.minimumAmount` | aporte mínimo | `amount`, R$ | não se aplica | 100 |
| treasure-titles | remuneração/rate/yield do item | rentabilidade | `rate`, % | base/intervalo do item | 100 % CDI |
| variable-incomes | comissões/tarifas e taxas semânticas | custo ou taxa | `fee`/`rate` | intervalo/base do item | 0.2 |

Campos `minimum`, `maximum`, `minimumAmount`, `maximumAmount`, `ticket` e `limit` só entram em `amount` quando representam operação/limite. Eles nunca são colocados em `rateMin`, `rateAvg` ou `rateMax`. Cada produto também preserva `family`, `modality`, `sourcePath`, `sourceEndpoint` e `offerIndex`, com `detail` legível.
