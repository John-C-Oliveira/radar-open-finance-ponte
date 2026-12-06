# Mapeamento de campos

| Família | Métrica | Fonte | Unidade/base |
|---|---|---|---|
| accounts | Mensalidade do pacote | `serviceBundles[].prices[].monthlyFee` | R$/mensal |
| accounts/loans/creditcards | Tarifas | `fees.services[].prices[].value` | R$/periodicidade derivada |
| loans | Juros | `interestRates[].applications[].indexer.rate`, `minimumRate`, `maximumRate` | pontos percentuais a.m. quando `PRE_FIXADO` |
| creditcards | Rotativo/parcelado | `interest.rates[]`, `interest.instalmentRates[]` | pontos percentuais a.m. |
| bank-fixed-incomes | Remuneração | `index.issueRemunerationRate.prices[].value` | % do indexador ou % a.a. |
| bank-fixed-incomes | Aplicação mínima | `investmentConditions.minimumAmount` | R$ / amount |
