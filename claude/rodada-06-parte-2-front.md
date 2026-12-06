RODADA 06 — PARTE 2 de 2: INTERFACE, ACEITE E EVIDÊNCIAS
(continuação da parte 1; regras gerais em `comunicacao/para-manus.md`)

C. INTERFACE

C1 PRIMEIRA TELA ENXUTA
- Banner: título, UMA frase e o seletor de análise. Remova da primeira dobra: status do radar, cartões de métricas decorativos, chamadas repetidas e o card verde "Próximo movimento".
- Status, horário da última coleta, nº de endpoints e cobertura vão para um botão/painel recolhível "Dados e cobertura" (recolhido por padrão), com a matriz da A4.
- Ação principal visível sem rolar: escolher PF/PJ, categoria, métrica e banco concorrente.

C2 SELETOR DE ANÁLISE (passo a passo)
- Ordem: Segmento (PF | PJ) → Categoria (Contas, Cartões, Cheque especial, Empréstimos, Financiamentos, Tarifas, Investimentos) → Métrica (lista de `metricLabel` existentes na categoria/segmento) → Banco concorrente.
- Estado na URL (`?seg=PF&cat=cartao&metrica=ANUIDADE&banco=itau`): recarregar ou compartilhar o link reproduz a análise.
- Opções sem dado ficam desabilitadas com o motivo (ex.: "sem dados PJ nesta categoria"). Nunca ofereça combinação que resulte em tela vazia sem explicar.
- Mobile: seletor em linha própria, empilhado, sem cortar controles.

C3 VALOR COM UNIDADE (componente único)
- `ValueWithUnit`: número em destaque + chip com unidade/base (ex.: "% a.m.", "% a.a.", "% do CDI", "IPCA + %", "R$") + linha com a periodicidade (ex.: "por mês", "por ano", "por evento", "por contratação"). Use o mesmo componente em cards, comparação, ranking e investimentos.
- Linha sem unidade, base ou periodicidade confirmadas: mostre "Não comparável" e o motivo; sem selo melhor/pior; fora de ranking.
- Faixas: "mín–máx (N faixas)" só como informação secundária, nunca como periodicidade.

C4 ESTADOS DO DADO (componente `DataStateBadge`)
- Textos e ícones FIXOS (não depender só de cor):
  - Confirmado — "Dado público confirmado"
  - Parcial — "Coleta parcial (N de M registros)"
  - Desatualizado — "Coletado há N dias"
  - Ilustrativo — "Ilustrativo — não usar com clientes"
  - Sem dado — com o motivo: "Banco não publicou", "Falha na coleta (HTTP x / timeout)", "Não se aplica", "Não coletado"
- Só `comparable = true` recebe selo melhor/pior/neutro. Ausência de dado NUNCA aparece como 0 nem como "grátis".
- Faixa de alerta no topo da análise quando houver dado ilustrativo, parcial ou desatualizado entre os itens exibidos.

C5 LISTA DE BANCOS E COBERTURA
- Ao escolher categoria + segmento, a lista mostra só instituições com dado (`com_dado`/`parcial`). Link "Mostrar também bancos sem dado" abre os demais com o motivo.
- "Dados e cobertura": matriz instituição × categoria (com dado, parcial, sem dado, falha), filtrável por segmento. "Principais bancos" primeiro (Itaú, Bradesco, Santander, Banco do Brasil, Caixa, Inter, BTG, XP, C6, Nubank).

C6 CARDS EM DOIS NÍVEIS
- Nível 1 (visível): banco, nome comercial da oferta, `ValueWithUnit`, faixa mín–máx, chip PF/PJ, `DataStateBadge`, data da coleta.
- Nível 2 (expansível "Detalhes"): texto da cobrança, base, indexador, observações, cobertura, e uma seção "Origem técnica" com os dados de `technical` (endpoint, família, código). Nenhum identificador técnico fora de "Detalhes".

C7 GRÁFICO
- Remova o "Pulso do mercado" atual.
- Novo `RankingMetrica`: aparece SOMENTE com segmento + categoria + métrica escolhidos. Barras horizontais, apenas linhas `comparable = true` com mesma unidade/base/periodicidade, valor escrito em cada barra, Sofisa destacada, frase fixa "Sofisa: Nº de N bancos com dado confirmado". Rodapé: "N bancos sem dado confirmado não aparecem".
- Menos de 3 bancos comparáveis: não desenhe o gráfico; mostre uma tabela curta e a explicação.
- Carregue sob demanda (lazy).

C8 COMPARAÇÃO SOFISA × CONCORRENTE
- Por métrica canônica (`metricKey`), segmento, unidade, base e periodicidade iguais. Lado a lado, com `ValueWithUnit` e estado em cada lado. Concorrente padrão: primeiro dos "Principais bancos" com ao menos um par `comparable`.
- Custo anual (conta/cartão): mensalidade do pacote ×12 + anuidade, mostrando cada parte, só quando todas as partes são `comparable` e têm periodicidade conhecida; senão "Sem dado".
- Legenda fixa: "Para taxas e tarifas, menor é melhor; para remuneração, maior é melhor."

C9 INVESTIMENTOS
- Tabela: tipo, indexador, remuneração (`ValueWithUnit`), aplicação mínima, limite máximo, prazo, carência, liquidez (chip: Diária | Com carência | No vencimento | Não informada), estado do dado.
- Filtros: tipo, indexador, liquidez. "Maior rentabilidade" só entre linhas do mesmo indexador e base. Sem mistura CDI × pré-fixado × IPCA+.

C10 CONFERIR PROPOSTA DO CLIENTE (tela/painel novo; usa `checkClientClaim`)
- Formulário guiado (sem texto livre): banco, segmento, categoria, métrica, valor, unidade/periodicidade/base (selects), indexador (investimento), carência e limite (opcionais).
- Resultado: o veredito da A7 com selo e frase; valor público do banco e valor da Sofisa lado a lado (só se `comparable`); lista "Pontos a validar com o cliente" (carência, limite, validade, condições de elegibilidade, indexador) gerada a partir dos campos não verificáveis.
- NÃO gere contraproposta nem sugestão de valor. Se qualquer lado não for confirmado, mostre o motivo e deixe claro que não é possível comparar.
- Aviso fixo: "O valor informado pelo cliente é uma alegação a validar. O Radar mostra apenas condições públicas de referência; ofertas personalizadas podem não aparecer."
- Dados do formulário apenas no navegador; não gravar nem enviar a servidor.

C11 ACESSIBILIDADE E DESEMPENHO
- Estados sempre com texto/ícone; foco visível; controles com label; ordem de tabulação lógica; contraste ≥ 4,5:1; sem rolagem horizontal em 390 px (exceto tabela dentro do próprio card).
- Ranking e Conferir proposta em `React.lazy`. O chunk principal não pode crescer em relação à rodada 05; informe tamanhos antes/depois.

D. CRITÉRIOS DE ACEITE (verificáveis)
1. Existe `segment` em toda linha; filtro PF/PJ não mostra linha do outro segmento (teste + print).
2. Nenhum card exibe valor sem unidade, base e periodicidade; ou mostra "Não comparável" (teste de componente ou varredura do DOM).
3. Nenhum identificador técnico (`opendata-`, nome de endpoint, `ANUIDADE_*` bruto) visível fora de "Detalhes" (varredura do DOM, com a lista de padrões no relatório).
4. Cada estado da C4 aparece com texto e ícone em pelo menos uma linha real ou fixture visual.
5. Selo melhor/pior só em `comparable`; linha parcial/desatualizada/ilustrativa/atípica sai neutra (teste).
6. Escolher categoria sem dado mostra explicação, nunca tela vazia (print).
7. O ranking só aparece com métrica escolhida e ≥ 3 bancos comparáveis; usa uma única unidade/base (teste).
8. "Pulso do mercado" antigo não existe mais no código (grep no relatório).
9. Banner: sem os blocos removidos na C1 na primeira dobra (print desktop e mobile).
10. URL reproduz a análise (teste: abrir com query e conferir os filtros).
11. Conferir proposta: os 6 casos da parte 1 (B7) passam; a tela nunca produz texto de contraproposta (grep + teste).
12. `pnpm check`, `pnpm test`, `pnpm build` passando; bundle principal ≤ rodada 05.

E. EVIDÊNCIAS (reais; em `evidencias/rodada-06/`)
E1 `api-json/conta.json` e `investimentos.json`: respostas públicas de `market.snapshot` após o rebuild, com `coverageMatrix`.
E2 `cobertura-bancos.csv`: matriz instituição × categoria × segmento.
E3 `sofisa-linhas.csv`: TODAS as linhas da Sofisa (categoria, segmento, oferta, métrica, mín/representativo/máx, unidade, base, periodicidade, estado, comparable).
E4 `varredura-dom.md`: resultado dos critérios 2 e 3 (padrões procurados e ocorrências).
E5 `mapeamento-segmento.md`, `snapshot-tamanho.md`, `validacao.txt`, `bundle.md` (antes/depois).
E6 Prints reais (UM script Playwright, trechos de elemento em tamanho real, desktop 1440×900 e mobile 390×844) com `prints/hashes.txt` (hash repetido invalida o item): topo da home; seletor; lista com dado; categoria sem dado; painel "Dados e cobertura"; card expandido em "Detalhes"; ranking; comparação Sofisa × concorrente padrão; investimentos (tabela e filtros); Conferir proposta com cada um dos 3 vereditos (dentro, não verificável por unidade, não verificável por falta de dado); menu mobile.
E7 Cenário de teste manual documentado em `cenario-itau.md`: reproduza no Radar, com valores de ENTRADA (não fatos), a fala do cliente (conta sem mensalidade, empréstimo 5% a.m., CDB 130% do CDI até R$ 20 mil, poupança 1,5% a.m. com carência de 6 meses) e registre o veredito do Radar para cada item e o motivo.
E8 Lighthouse (mobile e desktop) uma vez: Performance, Acessibilidade, Boas práticas, SEO, LCP, TBT, CLS.

ENTREGA
UM commit `rodada 06: resumo curto` com `projeto/`, `comunicacao/de-manus.md` e `evidencias/rodada-06/`. O `de-manus.md` traz: FEITO/PARCIAL/NÃO FEITO por item (A1–A7, B1–B8, C1–C11, D1–D12), ARQUIVOS ALTERADOS (`git diff --stat`), DÚVIDAS e bloqueios sem inventar verificações.
