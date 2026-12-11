---
tipo: operacion
dominio: operacion
estado: verificado-local
rama: chore/vercel-config
actualizado: 2026-12-11
tags: [veebot, vercel, despliegue, landing, frontend]
---

# 🚀 Despliegue del front en Vercel (prueba de la landing)

Qué hace falta para publicar `client/` en Vercel y por qué `client/vercel.json` dice lo que dice. El backend FastAPI y Supabase **no** se despliegan con esto: es una prueba de la landing.

## Qué se despliega
- `client/` (Vite + React, `npm`, `package-lock.json`). Build: `vite build` → `client/dist` (3.5 MB, 98 archivos). `dist/` está en el `.gitignore`: Vercel construye desde Git.
- La landing es estática y **no llama a la API** para un visitante sin token (`AuthContext` solo verifica si hay token). Login, onboarding y dashboard necesitan el backend: en esta prueba no funcionan, y es lo esperado.
- Única variable de entorno del cliente: `VITE_API_URL` (opcional; sin ella apunta a `http://127.0.0.1:8000`). Nunca poner secretos en variables `VITE_*`: viajan dentro del bundle ([[Variables_Entorno]]).

## `client/vercel.json`
| Campo | Valor | Por qué |
|---|---|---|
| `framework` / `outputDirectory` | `vite` / `dist` | Config como código: no depende de lo que se marque en el panel |
| `installCommand` | `npm ci` | El `pnpm-workspace.yaml` de la raíz puede hacer que Vercel elija pnpm; el lockfile de `client/` es de npm |
| `buildCommand` | `npm run build` | |
| `rewrites` | `/((?!assets/\|gpu-benchmarks/)[^.]*)` → `/index.html` | La app usa `BrowserRouter`: sin rewrite, recargar `/login`, `/contact`, `/privacy`… da 404. La regex excluye `assets/` y `gpu-benchmarks/` y todo lo que lleve un punto, así que un archivo que no existe da **404 de verdad** (un chunk de un deploy anterior o un `/robots.txt` no devuelven HTML con 200) |
| `headers` | `/assets/*` → `public, max-age=31536000, immutable` | Los archivos de `assets/` llevan hash en el nombre |
| | `/gpu-benchmarks/*` → `public, max-age=86400` | Los JSON no llevan hash: 1 día |

Vercel evalúa el sistema de archivos **antes** que los rewrites (confirmado con `@vercel/routing-utils`): los archivos reales nunca los pisa el rewrite.

## Ajustes que van en el panel (no se pueden poner en el archivo)
- **Root Directory:** `client`.
- **Node.js:** 22.x (Settings → General). Vite 7 pide Node ≥ 20.19 o 22.12; `client/package.json` no declara `engines`.
- **Production Branch:** `main`.

## Verificación hecha (2026-12-11)
- `npm ci` + `npm run typecheck` (0 errores) + `npm run build` (3121 módulos, 2.6 s) + `npm run preview`: carga inicial 147.92 KB JS y 31.19 KB CSS (gzip); la landing renderiza sin errores ni solicitudes fallidas en `/`, `/contact` y `/privacy`.
- `vercel.json` validado contra el esquema oficial (`openapi.vercel.sh/vercel.json`) y por `@vercel/routing-utils` (la librería con la que Vercel interpreta rewrites y headers): sin errores.
- Simulación del orden de Vercel (headers → archivos → rewrite → 404) con los archivos reales de `dist/`: **28 casos** (todas las rutas de la app, `/ruta/profunda`, chunk que existe y de un deploy anterior, benchmarks, favicon, `robots.txt`, `sitemap.xml`, `llms.txt`) resuelven como corresponde.
- **El `vite preview` local no valida los rewrites:** devuelve `index.html` para cualquier ruta, incluso `/ruta-que-no-existe`. Eso solo se ve en el deploy real.

## No verificado
- El deploy real en Vercel (estas pruebas son locales y de configuración).
- Safari, Firefox y teléfonos reales (nunca se probaron; el deploy de prueba es el momento).

## Para tener en cuenta
- Un `*.vercel.app` de producción **se indexa**. Para una prueba se puede agregar un header `X-Robots-Tag: noindex`, pero hay que quitarlo en el lanzamiento real: olvidarlo bloquea la indexación del JSON-LD y el SEO de la landing ([[Landing_Motor3D]], M8). No está en el archivo a propósito.
- Los previews de Vercel están protegidos con login por defecto; el dominio de producción es público.
- `npm ci` reporta 22 vulnerabilidades en dependencias (1 crítica, 14 altas) que ya estaban en el lockfile: revisar con `npm audit` antes del lanzamiento real.
- Si se despliega el backend: `VITE_API_URL` debe ser `https://` (con `http://` el navegador lo bloquea) y el CORS del backend debe permitir el dominio de Vercel.

## Relacionado
[[Entorno_Nube]] · [[Variables_Entorno]] · [[Landing_Motor3D]] · [[Bitacora_chore-vercel-config]] · [[Ramas_Git]]
