# Resumo dos dados — Rodada 03

## Antes
Rodada 01: conta 543 linhas e 0% em %, investimentos 1.225 linhas e 0% em %.

## Depois (snapshots públicos)
### conta: 732 linhas

| Categoria | Linhas | Kind | Qualidade | Periodicidade | Mín–máx observado |
|---|---:|---|---|---|---|
| Cartões | 263 | {'fee': 148, 'rate': 115} | {'atypical': 146, 'missing': 11, 'valid': 89, 'unavailable': 17} | {'sem periodicidade informada': 165, '1_faixa': 68, 'não se aplica': 17, '4_faixa': 13} | 0.00–10000.00 |
| Cheque especial | 28 | {'rate': 28} | {'valid': 20, 'atypical': 7, 'missing': 1} | {'sem periodicidade informada': 28} | 0.01–2.00 |
| Conta | 81 | {'fee': 72, 'amount': 9} | {'valid': 33, 'missing': 13, 'unavailable': 9, 'atypical': 26} | {'1_faixa': 55, 'não se aplica': 18, '2_faixa': 1, 'sem periodicidade informada': 7} | 0.00–999999.00 |
| Crédito | 41 | {'rate': 41} | {'unavailable': 41} | {'não se aplica': 41} | — |
| Empréstimos | 172 | {'fee': 35, 'rate': 137} | {'valid': 76, 'atypical': 68, 'missing': 28} | {'sem periodicidade informada': 140, '1_faixa': 32} | 0.00–6900.00 |
| Financiamentos | 147 | {'rate': 88, 'fee': 59} | {'valid': 34, 'atypical': 92, 'missing': 21} | {'sem periodicidade informada': 103, '1_faixa': 44} | 0.00–85110.00 |

Distribuição geral: `rate` 409, `fee` 314, `amount` 9.

### investimentos: 1590 linhas

| Categoria | Linhas | Kind | Qualidade | Periodicidade | Mín–máx observado |
|---|---:|---|---|---|---|
| COE | 29 | {'rate': 29} | {'unavailable': 29} | {'não se aplica': 29} | — |
| Fundos | 757 | {'rate': 14, 'amount': 743} | {'unavailable': 14, 'atypical': 475, 'valid': 266, 'missing': 2} | {'não se aplica': 757} | 0.01–20000000.00 |
| Renda Fixa | 29 | {'rate': 29} | {'unavailable': 29} | {'não se aplica': 29} | — |
| Renda Variável | 45 | {'rate': 20, 'fee': 25} | {'unavailable': 20, 'valid': 13, 'atypical': 8, 'missing': 4} | {'não se aplica': 20, 'sem periodicidade informada': 25} | 0.01–1.00 |
| Renda fixa bancária | 621 | {'rate': 621} | {'valid': 288, 'atypical': 324, 'missing': 9} | {'sem periodicidade informada': 621} | 0.00–2.07 |
| Renda fixa de crédito | 82 | {'fee': 82} | {'valid': 37, 'missing': 45} | {'sem periodicidade informada': 82} | 1.00–1.00 |
| Tesouro | 27 | {'fee': 27} | {'valid': 10, 'missing': 16, 'atypical': 1} | {'sem periodicidade informada': 27} | 0.02–1.00 |

Distribuição geral: `rate` 713, `fee` 134, `amount` 743.

Investimentos possui linhas `rate` quando o payload traz campos semânticos como `issueRemunerationRate.prices[].value` ou taxas de remuneração; valores mínimos/máximos permanecem em `amount` e não contaminam as taxas.
