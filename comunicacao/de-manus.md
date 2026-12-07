# Rodada 07 — inteligência competitiva do Sofisa

Data: 06/12/2026. Resultado: primeira etapa implementada na branch `feature/sofisa-competitive-intelligence`. O foco desta rodada é comparar ofertas públicas do Banco Sofisa com instituições concorrentes sem preencher lacunas com perfis ilustrativos nem presumir equivalência entre bases, unidades ou períodos.

## Implementação

Foram removidos os perfis sintéticos de conta, crédito e investimento. O backend deixa de gerar linhas de fallback e ignora snapshots legados que não sejam de origem `public-directory`. Quando não houver snapshot público confiável, a implementação retorna uma lista vazia e apresenta um estado de ausência de coleta, em vez de inventar valores.

O normalizador agora registra, quando identificado, família, versão, caminho JSON, significado e conversão do campo oficial em `technical.official`. Para crédito, distingue `applications[].indexer.rate` — mediana da taxa efetiva publicada por faixa — de `InterestRate.rate`, que tem função distinta na composição do indexador. Os OAS consultados definem quatro faixas nos grupos relevantes; ofertas com cobertura inferior ficam parciais e não comparáveis. Quando há uma média ponderada, a interface a nomeia como média ponderada das medianas por faixa, não como média individual observada. [1] [2] [3]

Não foi atribuída periodicidade mensal ao campo `monthlyFee` nem moeda confirmada a pacotes de conta sem esquema Open Data correspondente identificado no catálogo consultado. Esses registros ficam sem unidade e periodicidade confirmadas e fora de comparações. [5] Em investimentos, a remuneração é apresentada conforme o indexador — por exemplo, percentual do CDI ou indexador mais cupom — sem acrescentar `% a.a.` quando o OAS não especifica o período do cupom. [4]

Ranking e pareamento exigem comparabilidade explícita e agrupam por categoria, segmento/modalidade, métrica, unidade, base, periodicidade, indexador, tipo de investimento e condições de faixa, prazo, carência e liquidez. Para crédito, o tipo de produto também é considerado. Ofertas compatíveis repetidas de uma instituição são consolidadas pela mediana; condições incompatíveis permanecem separadas ou fora do ranking. A matriz de cobertura distingue falha de coleta, resposta sem oferta normalizável, família/segmento não listado e ausência sem revalidação recente.

## Validação e limites

`pnpm check` passou; `pnpm test` passou com 20 testes em 4 arquivos; `pnpm build` passou. `git diff --check` passou, e a busca na implementação de produção não encontrou o gerador nem as tabelas de perfis ilustrativos. A suíte imprime um aviso de `MANUS_OAUTH_API_URL` ausente em um teste de integração de plataforma, sem falhar. O build mantém o aviso do Vite sobre `/api/platform/config.js` sem `type="module"`; a compilação termina com sucesso.

A inspeção visual foi feita em um preview Vite estático. Ele não executou Express/tRPC, não acessou banco e não comprova resposta da API, coleta real, persistência ou estado mobile responsivo. Portanto, não houve validação de dados vivos nesta rodada. O preview mostrou a interface de espera sem valores inventados; a coleta pública e a configuração de ambiente precisam ser verificadas no ambiente integrado pelo responsável pelo deploy.

O arquivo `comunicacao/para-manus.md` continua indicando a antiga Rodada 00 e não foi alterado, pois sua autoria é reservada ao Claude. Esta entrega segue a continuidade e a autorização já dadas para a Rodada 07. A aplicação não foi publicada; deploy permanece com o usuário.

## Referências

[1]: https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/refs/heads/main/api_opendata_loans_do_open_finance_brasil/1.1.0.yaml "OAS Open Data de empréstimos 1.1.0"
[2]: https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/refs/heads/main/api_opendata_financings_do_open_finance_brasil/1.1.0.yaml "OAS Open Data de financiamentos 1.1.0"
[3]: https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/refs/heads/main/api_opendata_credit_cards_do_open_finance_brasil/1.1.0.yaml "OAS Open Data de cartões de crédito 1.1.0"
[4]: https://openbanking-brasil.github.io/openapi/swagger-apis/investments/1.0.1.yml "OAS de investimentos 1.0.1"
[5]: https://github.com/OpenBanking-Brasil/all-services-repo "Catálogo oficial de serviços Open Finance Brasil"
