---
tipo: bitacora
dominio: git
estado: vigente
rama: chore/vercel-config
actualizado: 2026-12-11
tags: [veebot, bitacora, vercel, despliegue]
---

# Bitácora — rama `chore/vercel-config`

## 2026-12-11
- **Pedido:** M10 integrado en `dev` (commit `a146360`, merge `3ecfa9a`). Pasar `dev` a `main` y desplegar la landing en Vercel a modo de prueba. Primero la comprobación local (`npm ci`, `typecheck`, `build`, `preview`) y después configurar `vercel.json`.
- **Base verificada:** `main` estaba 53 commits atrás y 0 adelante de `dev` (avance limpio, sin conflictos posibles); no había ningún `vercel.json`.
- **Qué se hizo:** se creó `client/vercel.json` (framework, comandos, rewrite de SPA y headers de caché). El detalle y el porqué de cada campo están en [[Despliegue_Vercel]].
- **Archivos:** `client/vercel.json` (nuevo) y estas notas del vault.
- **Decisión:** el rewrite no es el `/(.*)` de siempre. Excluye `assets/`, `gpu-benchmarks/` y todo lo que lleve un punto, para que un archivo que no existe dé 404 y no HTML con 200 (el caso real: un usuario con la pestaña abierta pide un chunk de un deploy anterior). Se probó con el esquema oficial, con `@vercel/routing-utils` y con una simulación de 28 casos.
- **No incluido a propósito:** el header `noindex` (olvidarlo en el lanzamiento real bloquearía el SEO), `engines` en `package.json` (Node 22.x se fija en el panel) y headers de seguridad/CSP (el script inline del tema y la precarga de la fuente los complican; es otro trabajo).
- **Pendiente:** el deploy real y la prueba en Safari, Firefox y teléfonos. Las vulnerabilidades de `npm audit` (22) ya estaban en el lockfile.
