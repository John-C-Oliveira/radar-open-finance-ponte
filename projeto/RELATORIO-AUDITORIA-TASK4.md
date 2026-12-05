# Relatório de auditoria técnica — Task 4

**Data da auditoria:** 05/12/2026  
**Escopo:** participantes, catálogo de endpoints, tentativas da Task 3, payloads persistidos e snapshots normalizados.  
**Fonte de diretório:** [Open Finance Brasil](https://data.directory.openbankingbrasil.org.br/participants)

## Resultado geral

A auditoria técnica foi concluída sem publicação ou alteração da interface. A cadeia de levantamento, classificação, consulta e persistência está funcionando e produziu dados auditáveis. A próxima etapa pode começar pela interface, mas existem ressalvas de normalização e apresentação que precisam ser tratadas antes de considerar o produto pronto para negócio.

A principal ressalva não está na gravação das tentativas. Ela está no normalizador atual: ele coleta todos os números encontrados em uma resposta e calcula uma média ampla. Isso pode misturar tarifas, limites, percentuais e outros valores da mesma resposta. Os produtos persistidos ainda carregam detalhes técnicos como `opendata-...`; isso já está previsto para ser removido na etapa de interface.

## Fluxo auditado

```mermaid
flowchart LR
    directory[Diretório oficial] --> participants[Participantes persistidos]
    directory --> catalog[Catálogo de endpoints]
    catalog --> workers[Três workers de consulta]
    workers --> attempts[Histórico de tentativas]
    workers --> payloads[Payloads brutos]
    payloads --> normalized[Produtos normalizados]
    normalized --> snapshots[Snapshots de Conta e Investimentos]
```

O diretório abastece duas trilhas independentes: o inventário de participantes e o catálogo de endpoints. Apenas endpoints elegíveis entram nos três workers. Cada tentativa é registrada antes e depois da consulta. Payloads aceitos são preservados e usados na reconstrução dos snapshots.

## Inventário de participantes

| Indicador | Resultado | Situação |
|---|---:|---|
| Organizações persistidas | 105 | Aprovado |
| Organizações ativas | 105 | Aprovado |
| Organizações com famílias registradas | 98 | Aprovado |
| Identificação por organização | Estável por `OrganisationId` | Aprovado |
| Famílias e servidores armazenados | Sim | Aprovado |

Os sete participantes ativos sem família registrada continuam no inventário. Eles não devem receber produtos, taxas ou categorias inventadas.

## Catálogo de endpoints

| Indicador | Resultado |
|---|---:|
| Endpoints catalogados | 6.865 |
| Organizações com endpoints catalogados | 98 |
| Endpoints elegíveis para acesso | 458 |
| Elegíveis na Fase 1 | 318 |
| Elegíveis na Fase 4A | 140 |
| Dados abertos mapeados fora do escopo inicial | 175 |
| Recursos não selecionados para dados abertos nesta etapa | 6.232 |

Os endpoints elegíveis possuem fase, categoria comercial, modalidade, URL, status de seleção e justificativa. Os identificadores técnicos continuam disponíveis para auditoria interna, mas não devem ser apresentados ao usuário final.

## Tentativas da Task 3

| Status | Total | Interpretação |
|---|---:|---|
| `success` | 322 | Retorno normalizado com pelo menos um produto |
| `empty` | 16 | JSON aceito, mas sem produto normalizável |
| `failed` | 120 | Falha antes de obter produto utilizável |
| Total | 458 | Todos os endpoints elegíveis processados |

A divisão dos workers foi equilibrada: Worker 1 processou 153 endpoints, Worker 2 processou 153 e Worker 3 processou 152. Cada worker terminou com 40 falhas, o que indica distribuição uniforme do lote e não concentração artificial em um worker.

Entre as tentativas, 338 aceitaram o JSON recebido e 120 falharam antes da aceitação do payload. Na execução auditada não houve status separado de timeout. As falhas devem continuar sendo consideradas indisponibilidade técnica até que a captura de causa de rede seja detalhada.

## Persistência de payloads

| Indicador | Resultado |
|---|---:|
| Registros de payload persistidos | 1.208 |
| Registros com payload bruto | 432 |
| Registros com erro | 776 |
| Instituições presentes nos payloads | 98 |

A tabela histórica de tentativas contém um registro por endpoint processado. A tabela de payloads mantém o retorno bruto e o erro associado. Na primeira execução ampliada, os 120 endpoints que falharam não tinham payload anterior associado à mesma combinação de instituição, fase, família e URL. Portanto, a preservação de payload anterior não foi exercitada por esses 120 casos específicos; a regra de atualização continua preservando o conteúdo existente quando uma nova falha apenas atualiza o erro.

## Snapshots reconstruídos

| Vertical | Produtos | Instituições | IDs duplicados | Produtos sem taxa |
|---|---:|---:|---:|---:|
| Conta | 174 | 41 | 0 | 35 |
| Investimentos | 156 | 29 | 0 | 69 |

Os produtos sem taxa são placeholders de indisponibilidade com `rateAvg = null`. Eles não entram em comparação nem são tratados como taxa zero. A auditoria não encontrou IDs duplicados nos snapshots mais recentes.

### Origem dos produtos

| Vertical | Dados públicos | Indisponíveis sem taxa |
|---|---:|---:|
| Conta | 139 | 35 |
| Investimentos | 87 | 69 |

Também foram encontrados 13 valores públicos iguais a zero na vertical Conta e 2 na vertical Investimentos. Esses valores vieram de payloads públicos e não de placeholders; a auditoria não os classificou como inventados. Ainda assim, eles exigem validação semântica na próxima etapa, porque zero pode significar gratuidade, ausência de cobrança ou campo sem aplicação.

## Ressalvas encontradas

### Normalização ampla de números

O normalizador atual seleciona números por caminhos que contenham termos como taxa, tarifa, valor, percentual, remuneração ou mínimo/máximo. Em algumas respostas, isso pode misturar valores de natureza diferente. Há produtos públicos com médias muito amplas, e isso precisa ser refinado por família e campo antes de transformar os dados em uma leitura comercial definitiva.

### Detalhes técnicos ainda presentes nos produtos

Os snapshots públicos ainda possuem detalhes como `opendata-accounts_personal-accounts · dados abertos`. Isso não é uma falha da persistência, mas é uma pendência explícita da próxima etapa de interface e apresentação comercial.

### Diagnóstico de rede insuficiente

As falhas da Task 3 foram registradas como `fetch failed` quando não houve resposta HTTP. O registro atual não diferencia DNS, TLS, conexão recusada e outros erros de transporte. A estrutura está pronta para isso, mas a captura da causa original do erro deve ser aprimorada numa manutenção posterior.

## Critérios de aceite da Task 4

| Critério | Resultado |
|---|---|
| Todos os endpoints elegíveis tiveram tentativa | Aprovado |
| Tentativas possuem status e horário | Aprovado |
| Sucessos, vazios e falhas são distintos | Aprovado |
| Falhas não geram taxa artificial | Aprovado na estrutura de persistência |
| Placeholders usam `rateAvg = null` | Aprovado |
| IDs dos snapshots são únicos | Aprovado |
| Participantes e endpoints estão auditáveis | Aprovado |
| Normalização semântica pronta para negócio | Ainda pendente no backend, fora do escopo desta correção de interface |
| Remoção dos nomes técnicos da interface | Aprovado na camada de apresentação |

## Conclusão e próximo passo

As Tasks 1, 2, 3 e 4 estão concluídas no backend e na auditoria. A base possui participantes, catálogo de endpoints, histórico de tentativas, payloads e snapshots ampliados. A próxima tarefa é a interface comercial, começando pela tradução das famílias técnicas para nomes de negócio, exposição dos participantes persistidos e indicação clara de disponibilidade por categoria.

A publicação continua bloqueada até a conclusão da interface, dos testes funcionais e da autorização explícita.

## Atualização da Task 5

A primeira alteração da interface comercial foi aplicada sem modificar os identificadores técnicos persistidos. A camada de apresentação agora traduz famílias técnicas para rótulos de negócio, substitui códigos internos por indicadores de disponibilidade e preserva a data/hora da última atualização válida. A classificação compartilhada também aceita as categorias adicionais do catálogo ampliado.

A validação final foi concluída com `pnpm check`, `pnpm build` e inspeção visual do Preview. Não houve publicação, push ou release.
