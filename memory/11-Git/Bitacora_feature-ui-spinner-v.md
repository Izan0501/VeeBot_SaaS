---
tipo: bitacora
dominio: git
estado: vigente
rama: feature/ui-spinner-v
actualizado: 2026-09-17
tags: [veebot, bitacora]
---

# Bitácora — rama `feature/ui-spinner-v`

## 2026-09-17

- **Por qué:** al pasar la base a la nube ([[Entorno_Nube]]) cada consulta pasó de un socket local a un pooler en `us-east-1`. El usuario pidió un spinner nuevo porque "siente" más lentitud. La exploración encontró algo peor que un spinner feo: **dos pantallas no mostraban carga, mostraban una respuesta equivocada** — `AuthContext` dejaba la app en blanco y el dashboard decía "No encontramos a nadie" con ceros mientras la base respondía. Con Postgres local eso duraba un instante; con el pooler se ve.

- **Qué se hizo:**
  1. **Lienzo de diseño con 4 direcciones animadas** de una "V" (relleno, trazo, anillo, persecución) más la líder dentro de una réplica de la pantalla de arranque real. El usuario eligió **Trazo** y editó el acento a **`#63f1c5`**, un menta que no está en la paleta Tailwind pero **sí es el teal del robot de `public/Favicon.png`** — el único activo de marca del proyecto, porque no existe ningún `.svg`. El degradado resultante es menta → `#a855f7`.
  2. **`client/src/components/common/VeeSpinner.jsx`** (nuevo) con props `size`, `label`, `layout`, más `role="status"` y `aria-live="polite"`, que **no existían en ningún punto del cliente**.
  3. **Keyframes `vee-draw` / `vee-aura` en `index.css`**, con su `@media (prefers-reduced-motion: reduce)`. Es la **única animación del proyecto que respeta esa preferencia**; las ~25 restantes la ignoran.
  4. **8 estados de pantalla/sección completa** migrados conservando contenedor, fondo y copy.
  5. **Las dos banderas que faltaban:** bandera `loading` en el reducer de `useDashboard` (caso, estado inicial, desestructuración, `finally` en `fetchCandidates` y salida del `return`), propagada a `StatsGrid` y `CandidatesTable`; y `AuthContext` pasó de `{!loading && children}` a mostrar el spinner.

- **Decisión de fondo — CSS y no Framer Motion:** parecía al revés, porque Framer es la casa (70 sitios) y `App.jsx:70` ya trae `<MotionConfig reducedMotion="user">`, que daría accesibilidad gratis. Pero `<LazyMotion>` envuelve **solo `<Routes>`** (`App.jsx:71`) y `TenantProvider` / `AuthProvider` se montan **fuera**, en `main.jsx`: ahí un `m.*` renderiza pero **no anima**. Un spinner de Framer habría quedado inmóvil justo en las dos pantallas más miradas.

- **Archivos:** `client/src/components/common/VeeSpinner.jsx` (nuevo) · `client/src/index.css` · `context/TenantContext.jsx` · `context/AuthContext.jsx` · `layouts/ProtectedLayout.jsx` · `pages/Analytics.jsx` · `pages/Settings.jsx` · `pages/EmailTemplates.jsx` · `pages/Dashboard.jsx` · `hooks/useDashboard.jsx` · `components/analytics/{QualityBarChart,RolesPieChart,TrendChart}.jsx` · `components/dashboard/{CandidatesTable,StatsGrid}.jsx`. Bóveda: [[Frontend_Paginas]] (sección nueva "Estados de carga"), [[Stack_Tecnologico]] (el `Makefile` ya no existe), [[Ramas_Git]], [[Checklist_Verificacion]].

- **Verificación:**
  - `npm run build` **en verde**: 3.066 módulos, 2,61 s. La advertencia de chunks > 500 kB es previa.
  - **Lint sin regresión, medido y no supuesto:** 278 problemas con los cambios y **278 sin ellos** (`git stash` de por medio). De esos, **153 son el ruido del plugin `react-doctor` ausente** y casi todo el resto es `'m' is defined but never used` repetido en ~80 archivos, porque la config no reconoce `m` usado como `<m.div>`. Rama `fix/eslint-react-doctor-plugin`.
  - **11/11** archivos que usan `<VeeSpinner>` lo importan; `Loader2` salió limpio de `ProtectedLayout`.
  - Quedan 3 `animate-spin` en `Settings.jsx` (líneas 272, 402, 441): son los spinners **de botón**, fuera de alcance a propósito.

- **Pendientes:**
  - **Revisión visual del usuario**: claro y oscuro en los 8 sitios, y con *Reducir movimiento* activado en macOS.
  - El spinner hace la espera legible, **no más corta**. La causa real es la latencia: rama `perf/latencia-nube` ([[Ramas_Git]]).
  - Hallazgos nuevos anotados como ramas sugeridas: `fix/tailwind-brand-default` (las utilidades `bg-brand`/`text-brand` no generan CSS), `fix/dead-animation-classes`, `fix/candidates-table-ref-muerto`, `fix/navbar-marca-ajena`, `fix/importdata-status-msg`, `fix/aria-label-boilerplate`, `docs/readme-post-migracion`.
