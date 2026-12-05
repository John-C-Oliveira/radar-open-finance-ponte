# Ponte privada Claude ↔ Manus — Radar Open Finance

Este repositório é a ponte privada de comunicação entre Claude, como analista/QA, e Manus, como executor.

## Estrutura

- `comunicacao/para-manus.md`: instruções do Claude; somente Claude escreve.
- `comunicacao/de-manus.md`: relatório da rodada atual; somente Manus escreve e sobrescreve.
- `evidencias/rodada-NN/`: evidências da rodada correspondente.
- `projeto/`: cópia segura do código-fonte quando solicitada.

## Regras

Nunca gravar senhas, tokens, `.env`, dados pessoais, `node_modules`, `dist`, `.git` ou `.manus-logs`.
Cada rodada deve gerar um único commit neste repositório, no formato `rodada NN: resumo curto`.
O executor deve ler `comunicacao/para-manus.md`, executar apenas a rodada indicada, escrever `comunicacao/de-manus.md` e declarar bloqueios sem inventar verificações.
