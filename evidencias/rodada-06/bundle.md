# Bundle — Rodada 06

Build executado em 06/12/2026 com `pnpm build`.

| Artefato | Rodada 05 | Rodada 06 | Observação |
|---|---:|---:|---|
| Bundle principal JS | 458.23 kB | 460.76 kB | Cresceu 2.53 kB; acima da meta de não crescer |
| ClaimPanel lazy | inexistente | 3.84 kB | Carregado sob demanda |
| DeferredPanels lazy | 12.91 kB | 12.91 kB | Mantido separado |
| CSS | 103.41 kB | 103.59 kB | Crescimento residual |

O build passa, mas o critério de bundle principal menor ou igual à Rodada 05 fica **PARCIAL**, pois o seletor, estados, cobertura e ranking adicionaram código ao módulo principal. O painel de conferência foi separado em chunk lazy para evitar aumento equivalente no carregamento inicial.
