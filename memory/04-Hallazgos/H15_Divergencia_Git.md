---
tipo: hallazgo
dominio: git
severidad: baja
estado: cerrado
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, hallazgo, git]
---

# H15 · `dev` detrás de `main` (cerrado)

## Evidencia (análisis inicial)
`git log dev..main` mostraba `bd9b667 refactor: model AI changed to gemini flash 2.5`.

## Cierre (2026-09-14)
Al crear la rama, `git merge --ff-only main` respondió *Already up to date*: `dev` ya estaba en `bd9b667`, igual que `main`. `refactor/db-structure` parte de `bd9b667`.

Ver [[Bitacora_refactor-db-structure]] · [[Ramas_Git]]
