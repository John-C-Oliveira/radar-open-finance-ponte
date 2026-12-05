# Periodicidade — Rodada 03

A normalização agora consulta o campo irmão `interval` no mesmo objeto da oferta, por meio de `intervalIndex`, antes de aplicar a conversão de texto. O código antigo percorria escalares sem preservar o caminho do objeto irmão e por isso caía em “sem periodicidade informada”.

| Família | Campo de origem | Campo irmão/base | Conversão |
|---|---|---|---|
| accounts | `fees.services[].prices[].value` | `fees.services[].prices[].interval` | MONTH → mensal; YEAR → anual; EVENT → por evento |
| creditcards | `fees.*.prices[].value` e `interestRates[].rate` | `interval` ou base declarada | tarifa em R$; taxa em % |
| loans / financings / unarranged | `interestRates[].rate`, `applications[].customers.rate` | base/interval do mesmo item | taxa em %; ausência explícita permanece sem periodicidade informada |
| bank-fixed-incomes / credit-fixed-incomes | `issueRemunerationRate.prices[].value` | `prices[].interval` e base de remuneração | taxa/rentabilidade em % |
| funds / treasure-titles / variable-incomes | taxas e remunerações semânticas do item | intervalo/base correspondente quando presente | taxa em %; valores de aporte em amount |

Exemplo real cortado está em `amostras-payload/accounts.json`: o valor em `fees.services[].prices[].value` é lido junto ao `interval` do mesmo elemento.
