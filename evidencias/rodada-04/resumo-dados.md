# Rodada 04 — resumo de dados

A normalização foi substituída por mapeamento explícito de contas, cartões, crédito/empréstimos e renda fixa bancária. `customers.rate` só pesa a média quando a soma fica em 1 ± 0,02; caso contrário, usa-se mediana. `operationRate`, `code`, `name`, `eventLimitQuantity`, `freeEventQuantity` e `interval` não são usados como preço/taxa. `interval` é preservado apenas como faixa (`tier`).
