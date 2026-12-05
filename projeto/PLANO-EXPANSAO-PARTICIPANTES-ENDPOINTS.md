# Plano de expansão do Radar Open Finance

## Objetivo

Ampliar a cobertura do Radar Open Finance a partir do diretório oficial de participantes, separando claramente:

- quem está publicado no diretório;
- quais famílias de negócio cada participante possui;
- quais endpoints podem ser consultados;
- quais consultas retornaram dados válidos;
- quais consultas falharam ou não retornaram dados.

A interface comercial será tratada somente depois que as etapas de levantamento, separação e persistência estiverem concluídas e validadas.

Fonte oficial de participantes: <https://web.directory.openbankingbrasil.org.br/participants>

API oficial consumida pelo explorador: <https://data.directory.openbankingbrasil.org.br/participants>

## Escopo desta fase

Esta fase contém três tasks técnicas:

1. Levantar os participantes que possuem famílias de endpoints relevantes.
2. Separar e classificar os endpoints que serão acessados.
3. Consultar os endpoints e persistir tanto os dados válidos quanto o resultado das falhas.

Ficam fora desta fase:

- redesign da interface;
- exposição dos novos participantes na tela;
- comparação lado a lado;
- publicação da aplicação;
- push ou release de produção.

## Task 1 — Levantamento dos participantes e das famílias disponíveis

### Objetivo

Consultar o diretório oficial completo e formar um inventário de participantes, sem limitar a coleta ao catálogo fixo atual de 11 instituições.

### Dados a extrair por participante

- `OrganisationId`;
- razão social e nome de exibição;
- CNPJ ou número de registro, quando disponível;
- status no diretório;
- servidores de autorização publicados;
- famílias de API disponíveis;
- quantidade de recursos e endpoints de descoberta;
- data/hora da consulta do diretório.

### Famílias comerciais prioritárias

A classificação interna deve reconhecer, no mínimo:

- contas para pessoa física;
- contas para empresas;
- cartões para pessoa física;
- cartões para empresas;
- empréstimos pessoais;
- empréstimos empresariais;
- financiamentos pessoais;
- financiamentos empresariais;
- cheque especial;
- renda fixa bancária;
- renda fixa de crédito;
- fundos de investimento;
- tesouro;
- renda variável;
- previdência;
- seguros;
- câmbio;
- serviços de adquirência.

Os identificadores técnicos permanecem apenas para uso interno. Eles não devem aparecer como texto de negócio na interface.

### Regras

- Participante ativo deve ser mantido no inventário mesmo que não possua endpoint de dados abertos.
- Participante com endpoint de outra família deve ser mantido, mas não deve ser tratado como elegível para todas as categorias.
- Uma organização pode possuir mais de um servidor e mais de uma família.
- O inventário deve usar uma chave estável composta pelo participante, fase/família, versão e URL do endpoint.
- Duplicidades do diretório devem ser consolidadas sem apagar a informação de origem.
- O levantamento não deve gerar taxas nem produtos comerciais.

### Critérios de aceite

- A resposta oficial é lida integralmente.
- O total de participantes do diretório é registrado.
- Todos os participantes ativos são identificáveis no inventário.
- As famílias de negócio e seus nomes técnicos são armazenados separadamente.
- É possível responder quais participantes possuem cada família.
- A execução pode ser repetida sem criar duplicidades.

## Task 2 — Separação dos endpoints elegíveis para acesso

### Objetivo

Transformar o inventário do diretório em uma fila explícita de endpoints que podem ser consultados pelo Radar.

### Campos recomendados para cada endpoint

- identificador estável;
- `organisationId`;
- nome da instituição;
- número de registro;
- fase do Open Finance;
- família técnica;
- categoria comercial;
- modalidade, como pessoa física ou empresa;
- versão da API;
- URL de descoberta;
- status do diretório;
- status interno da seleção;
- motivo da não seleção, quando aplicável;
- `discoveredAt`;
- `lastAttemptAt`;
- `lastSuccessAt`;
- `lastHttpStatus`;
- mensagem de erro resumida.

### Fases e roteamento

- Fase 1 deve contemplar contas, cartões, crédito, financiamentos e modalidades relacionadas a dados bancários.
- Fase 4A deve contemplar investimentos, incluindo renda fixa, fundos, tesouro e renda variável quando publicados como dados abertos de investimentos.
- Famílias fora do escopo inicial podem ser inventariadas e marcadas como `mapeada`, mas não devem ser consultadas até haver um normalizador específico.

### Regras de seleção

- Consultar somente endpoints de descoberta válidos, ativos e sem placeholders não resolvidos.
- Não descartar instituições apenas porque elas não estão no catálogo comercial atual.
- Um endpoint não selecionado continua persistido para auditoria, com o respectivo motivo.
- A seleção deve ser determinada pela família técnica e pela fase, nunca pelo nome da instituição.
- O limite de concorrência deve ser controlado para não sobrecarregar o diretório nem os participantes.
- O timeout padrão por instituição/endpoints continua sendo de 8 segundos, salvo ajuste documentado.

### Critérios de aceite

- Existe uma lista separada de endpoints elegíveis por fase.
- Cada endpoint possui categoria comercial e modalidade identificadas.
- É possível saber por que um endpoint foi incluído ou excluído.
- A lista não fica limitada aos 11 bancos do catálogo anterior.
- A mesma URL não aparece duas vezes para a mesma versão e família.

## Task 3 — Consulta e persistência dos resultados

### Objetivo

Consultar os endpoints elegíveis e salvar o retorno bruto, o resultado da tentativa e os dados normalizados, preservando o histórico válido.

### Persistência mínima

A base deve distinguir pelo menos três registros relacionados:

1. **Inventário** — o endpoint existe e foi encontrado no diretório.
2. **Tentativa de consulta** — uma execução foi feita, com sucesso ou falha.
3. **Payload válido** — o retorno bruto foi aceito e pode ser normalizado.

### Status de consulta

Cada tentativa deve registrar um status de mapeamento, por exemplo:

- `pending` — ainda não consultado;
- `success` — resposta válida recebida;
- `empty` — resposta HTTP válida, mas sem dados utilizáveis;
- `failed` — erro HTTP, JSON inválido ou falha de normalização;
- `timeout` — excedeu o limite de tempo;
- `inactive` — endpoint deixou de estar ativo;
- `not_supported` — família conhecida no diretório, mas ainda não possui normalizador.

### Regra para dados que não retornarem

Quando uma consulta falhar ou retornar sem dados, não deve ser criada uma taxa artificial. Deve ser persistido um registro de mapeamento contendo:

- instituição;
- endpoint;
- fase e categoria;
- data e hora da tentativa;
- status da tentativa;
- código HTTP, quando houver;
- mensagem técnica resumida para auditoria;
- indicação de que não há payload válido nesta tentativa;
- referência ao último payload válido, se existir.

O dado anterior válido deve permanecer disponível para cache e comparação, com sua própria data de atualização. A falha nova deve aparecer como evento de consulta, não como substituição da taxa anterior.

### Regra para retornos válidos

- Salvar o payload bruto antes da normalização final.
- Validar que o JSON possui estrutura esperada.
- Normalizar somente valores numéricos encontrados em campos de taxa, tarifa, preço ou remuneração.
- Associar cada produto ao endpoint, à família e à data da consulta bem-sucedida.
- Deduplicar produtos pela combinação de instituição, família, modalidade, produto e endpoint.
- Rejeitar valores não numéricos ou estruturalmente ambíguos.
- Atualizar o snapshot somente com dados válidos e com preservação por instituição/endpoints que falharam.

### Critérios de aceite

- Cada tentativa possui status e horário.
- Falhas ficam persistidas para mapeamento e diagnóstico.
- Falhas não apagam o último payload ou produto válido.
- Respostas vazias não produzem taxas com valor zero.
- Produtos válidos possuem origem, endpoint, categoria, modalidade e data de atualização.
- É possível listar participantes com sucesso, sem dados, timeout e erro.
- A coleta de uma instituição com erro não interrompe as demais.
- A execução é idempotente para o mesmo endpoint e versão.

## Ordem de execução

1. Implementar ou ajustar a estrutura do inventário de participantes e famílias.
2. Rodar uma leitura completa do diretório oficial e validar a contagem encontrada.
3. Gerar a fila de endpoints elegíveis por fase e categoria comercial.
4. Criar ou ajustar o registro de tentativas de consulta.
5. Executar a coleta controlada, com timeout e concorrência limitados.
6. Persistir sucesso, vazio, erro e timeout sem apagar dados válidos anteriores.
7. Recalcular snapshots apenas com dados normalizados aceitos.
8. Produzir uma auditoria técnica antes de começar a interface.

## Auditoria obrigatória antes da interface

A próxima fase só deve começar quando houver um relatório com:

- total de participantes encontrados;
- total de participantes ativos;
- total por família comercial;
- total de endpoints elegíveis por fase;
- total de tentativas por status;
- total de payloads válidos;
- total de endpoints vazios, com erro e em timeout;
- lista de instituições com dados válidos por categoria;
- lista de instituições sem dados válidos por categoria;
- confirmação de que nenhum valor foi inventado.

## Regra de publicação

Nenhuma alteração desta fase deve ser publicada automaticamente. O projeto deve permanecer em desenvolvimento até a conclusão do contexto total, incluindo a futura etapa de interface e a autorização explícita para publicação.

## Situação inicial registrada

Na consulta oficial usada para este plano, o diretório retornou 105 organizações ativas e 54 organizações com pelo menos uma família de dados abertos. O catálogo atual do Radar, por outro lado, está limitado a 11 instituições, portanto essa limitação deve ser removida durante as Tasks 1 e 2.

## Status de execução

### Task 1 — concluída em 05/12/2026

Foi criada a tabela `openfinance_participants` para persistir o levantamento completo do diretório, separada do inventário de endpoints que será tratado na Task 2. A sincronização gravou 105 participantes, todos com status ativo, e 98 com pelo menos uma família de API registrada. Para cada participante foram armazenados o identificador da organização, o nome, o número de registro quando disponível, as famílias técnicas encontradas, os servidores de autorização e a data/hora do levantamento.

A coleta executada registrou 158 endpoints da Fase 1 e 82 endpoints da Fase 4A no inventário já existente, com sucessos e falhas contabilizados sem interromper a rotina. Esses endpoints ainda não representam a expansão comercial da interface: a seleção, classificação e fila ampliada de acesso continuam reservadas para a Task 2.

Não houve alteração de interface, publicação, push ou release nesta etapa.

### Task 2 — concluída em 05/12/2026

Foi criada a tabela `openfinance_endpoint_catalog`, separada do inventário de endpoints que já era usado pela rotina de consulta. O catálogo persistiu 6.865 registros de endpoints associados a 98 organizações, incluindo recursos elegíveis, recursos de dados abertos mapeados fora do escopo inicial e recursos técnicos mantidos somente para auditoria.

A classificação resultou em 458 endpoints elegíveis para a fila inicial de acesso, sendo 318 da Fase 1 e 140 da Fase 4A. Esses registros pertencem a 51 organizações na Fase 1 e 35 organizações na Fase 4A. Também foram registrados 175 recursos de dados abertos mapeados fora do escopo inicial e 6.232 recursos não selecionados para coleta de dados abertos nesta etapa.

As categorias comerciais foram gravadas no catálogo sem expor o identificador técnico: Conta, Cartões, Empréstimos, Financiamentos, Renda fixa bancária, Renda fixa de crédito, Fundos, Tesouro, Renda variável, Previdência, Seguros, Câmbio, Adquirência, Capitalização e Outros dados abertos. A modalidade foi classificada quando identificável como Pessoa física, Pessoa jurídica ou Investimentos.

Nenhum endpoint da nova fila ampliada foi consultado nesta Task 2. A execução forçada usada para preencher o catálogo apenas refez a rotina já existente das fases atuais; a consulta dos 458 endpoints elegíveis fica reservada para a Task 3.

### Task 3 — concluída em 05/12/2026

Foi criada a tabela `openfinance_endpoint_attempts` para registrar o histórico de cada tentativa sem sobrescrever o diagnóstico anterior. A execução foi feita por um coordenador único com três workers determinísticos, distribuídos em lotes de 153, 153 e 152 endpoints. Cada worker usou concorrência interna limitada e timeout de 8 segundos.

Os 458 endpoints elegíveis foram processados. O resultado foi de 322 retornos com dados normalizados, 16 respostas válidas sem produto utilizável e 120 falhas. Não houve timeout separado nesta execução. As tentativas foram gravadas por endpoint, worker, instituição, fase, família, status, código HTTP, mensagem de erro, aceitação do payload e horários de início e conclusão.

Dos 458 endpoints, 338 tiveram payload JSON aceito e 120 falharam antes da aceitação do payload. Os snapshots foram reconstruídos a partir dos payloads persistidos: o snapshot de Conta passou a conter 174 produtos de 41 instituições e o de Investimentos passou a conter 156 produtos de 29 instituições. A preservação do payload válido anterior continua sendo feita quando uma nova tentativa falha.

O comando operacional ficou disponível como `pnpm openfinance:collect`. Não houve alteração de interface, publicação, push ou release nesta etapa.

### Task 4 — concluída em 05/12/2026

Foi produzido o relatório [RELATORIO-AUDITORIA-TASK4.md](./RELATORIO-AUDITORIA-TASK4.md), cobrindo participantes, catálogo, tentativas, payloads e snapshots. A auditoria confirmou 105 participantes persistidos, 6.865 endpoints catalogados, 458 tentativas na Task 3, 174 produtos de Conta, 156 produtos de Investimentos e nenhum ID duplicado nos snapshots mais recentes.

Também foram registradas três ressalvas para a próxima etapa: o normalizador ainda agrega números de naturezas diferentes em algumas respostas, os detalhes dos produtos ainda carregam identificadores técnicos e os erros de transporte ainda aparecem de forma genérica como `fetch failed`. Nenhuma dessas ressalvas autoriza a criação de taxas artificiais; placeholders continuam com `rateAvg = null`.

A próxima fase é a Task 5, voltada à interface comercial, tradução dos nomes técnicos e exibição da disponibilidade por categoria. A publicação permanece bloqueada.

### Task 5 — interface comercial em andamento

Foi iniciada a remoção dos identificadores técnicos da camada de apresentação. A interface passou a traduzir famílias de contas, cartões, empréstimos, financiamentos e investimentos para nomes comerciais, mantendo a família técnica somente para busca interna e auditoria. Códigos internos de instituição deixaram de ser exibidos na tabela e no mobile; no lugar deles aparecem indicadores como “Dados públicos” e “Sem dados disponíveis”, com data/hora da última atualização válida quando houver dado.

O vocabulário compartilhado também foi ampliado para aceitar as categorias comerciais presentes no catálogo das Tasks 1–3, incluindo renda fixa bancária, renda fixa de crédito, tesouro, previdência, seguros, câmbio, adquirência, antecipação de recebíveis e capitalização. Placeholders continuam com taxa `—` e não entram no pareamento comparativo. `pnpm check` e `pnpm build` passaram, e o Preview foi inspecionado visualmente sem identificar os identificadores técnicos na interface. A publicação permanece bloqueada.
