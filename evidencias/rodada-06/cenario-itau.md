# Cenário Itaú — teste manual

Os valores abaixo são entradas de teste fornecidas pelo usuário, não fatos atribuídos ao Itaú.

| Alegação de entrada | Consulta no Radar | Veredito esperado/conservador |
|---|---|---|
| Conta sem abertura e sem mensalidade | Conta, PF, tarifa/mensalidade, unidade R$ e periodicidade mensal | Só é verificável se existir linha pública confirmada com a mesma métrica. Se houver unidade/base/periodicidade divergente, `não verificável`. |
| Empréstimo a 5% a.m. | Empréstimo, PF, taxa de juros, `%` e `a.m.` | Não comparar com uma linha pública anual ou com base não confirmada. O Radar retorna `não verificável` nesses casos. |
| CDB a 130% do CDI até R$ 20.000 | Investimento, CDB, remuneração, `% do CDI`, limite R$ 20.000 | Só pode ser `dentro do público`, `melhor` ou `pior` se houver faixa pública confirmada do mesmo indexador, base, segmento aplicável e periodicidade. |
| Poupança a 1,5% a.m. com carência de seis meses | Investimento, poupança, `% a.m.` e carência de 6 meses | Sem linha de poupança publicada no snapshot, o veredito é `não verificável — sem dado público confirmado`; o Radar não inventa poupança. |

O formulário de Conferir proposta não gera contraproposta, não envia os dados ao servidor e exibe os pontos que precisam ser validados: carência, limite, validade, elegibilidade, indexador e condições personalizadas.
