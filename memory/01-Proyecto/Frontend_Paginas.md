---
tipo: proyecto
dominio: proyecto
estado: vigente
rama: refactor/m8-footer-global-polish
actualizado: 2026-12-08
tags: [veebot, frontend, react, paginas]
---

# 🖥️ Frontend React: páginas, APIs y datos

> Referencia para `feature/supabase-auth-integration` y `refactor/ai-gateway-backend` ([[Ramas_Git]]).

## Rutas (`client/src/App.jsx`)
| Ruta | Página | APIs y datos | Acceso |
|---|---|---|---|
| `/` | LandingPage | Estática ([[Planes_y_Limites]] muestra precios) | Pública |
| `/login` | Login | `authAPI.login` y handoff del token al subdominio | Pública |
| `/register` | redirige a `/onboarding` | — | Pública |
| `/auth/handoff` | AuthHandoff | Token en la URL → `localStorage` del subdominio | Pública |
| `/onboarding` | Onboarding | POST `/onboarding` (empresa, subdominio, nicho, colores, admin) | Pública |
| `/contact`, `/faq`, `/terms`, `/privacy` | Estáticas | POST `/contact` | Pública |
| `/dashboard` | Dashboard + `useDashboard` | candidatos, historial del chat, `featuresAPI.analyzeChat` (IA en el backend), borrar, enviar email | Auth |
| `/digital-twin` | DigitalTwin | memoria del twin y `candidatesAPI.chatWithCandidate` (el backend arma el RAG); el conteo lo devuelve el backend | Auth |
| `/import` | ImportData | `upload` y refresco de `getAll()` hasta que el candidato tenga `analyzed_at`: el scoring lo hace el worker | Auth |
| `/export` | DataExport | `getAll` y CSV/JSON generado en el cliente (gratis) | Auth |
| `/settings` | Settings | `getMe`, `updateProfile` (incluye **role**), branding, contraseña, checkout, portal, borrar cuenta, seed | Auth |
| `/upgrade` | Upgrade | `getMe`, checkout de Lemon (overlay) | Auth |
| `/analytics` | Analytics | `getAll` + `getMe.min_score`; agregaciones en el cliente | Solo premium en el front |
| `/emails` | EmailTemplates | plantillas `interview` y `rejection` | Solo premium en el front |
| `/comparator` | Comparator | `getAll` + **`compareWithGemini` en el navegador** | Solo premium en el front |

## Contextos y utilidades
- `AuthContext.jsx`: valida la sesión con `getMe` y calcula `isPremium` con su propia lista de roles ([[H17_Roles_Premium_Inconsistentes]]).
- `TenantContext.jsx`: resuelve el subdominio, pide el branding público y aplica las variables CSS. Tiene su propia lista `PLATFORM_SUBDOMAINS` ([[H13_Subdominios_Reservados]]).
- `utils/domain.js`: cookie de sesión a nivel de dominio, `getTenantOrigin` y `logoutAndRedirect`.
- `utils/analyticsUtils.js`: `normalizeRole` (origen de `role_family`, ver [[Tabla_Candidate_Analyses]]) y `parseDate` ([[H14_Fechas_Sin_Anio]]).

## Observaciones de datos (inf)
- En Onboarding, el campo etiquetado "Color de Acento" se envía como `branding.secondary_color`; Settings, en cambio, guarda `accent_color`. [[Tabla_Tenant_Branding]] conserva los tres colores.
- `TenantContext` lee `data.logo_url`, pero la API devuelve `company_logo_url`, así que el logo nunca se muestra. El destino es `logo_path` en el bucket `tenant-assets` ([[Storage_Buckets_y_Politicas]]).
- La tabla de candidatos busca el email en claves inexistentes (`metadata.email`, `contact_info.email`…). El destino es solo `candidates.email` ([[Tabla_Candidatos]]).

## Estados de carga (2026-09-17, `feature/ui-spinner-v`)

> Motivo: al pasar la base a la nube ([[Entorno_Nube]]) cada consulta pasó de un socket local a un pooler en `us-east-1`. La latencia se volvió visible y quedó expuesto que **dos pantallas no mostraban carga: mostraban una respuesta equivocada**.

### Componente único: `client/src/components/common/VeeSpinner.jsx`
Una "V" que se dibuja sola con `stroke-dashoffset` y sigue de largo hasta borrarse, para **no insinuar un porcentaje** en esperas indeterminadas.

| Prop | Por defecto | Uso |
|---|---|---|
| `size` | `40` | px. 40 en pantalla completa, 20 en línea |
| `label` | — | Texto en español con `…`. Sin él no se renderiza rótulo |
| `layout` | `'stack'` | `stack` (rótulo debajo) o `inline` (al lado). **No** controla el fondo: cada sitio conserva el suyo |

- **Keyframes en `index.css`, no en Framer Motion.** `<LazyMotion>` solo envuelve `<Routes>` (`App.jsx:71`), pero `TenantProvider` y `AuthProvider` se montan fuera, en `main.jsx`: ahí un `m.*` renderiza pero **no anima**. Es la razón de que el spinner sea CSS.
- **Es la única animación del proyecto que respeta `prefers-reduced-motion`**; las ~25 restantes de `index.css` la ignoran.
- Agrega `role="status"` + `aria-live="polite"`, inexistentes en todo el cliente hasta ahora.
- Color `#63f1c5` → `#a855f7`. El menta no está en la paleta Tailwind, pero es el teal del robot de `public/Favicon.png`, **el único activo de marca del proyecto** (no hay ningún `.svg`). Elegido por el usuario sobre el lienzo de diseño.
- `useId()` por instancia: sin eso, dos spinners en pantalla comparten el mismo degradado.

### Dónde se usa
Reemplaza el indicador y **conserva el contenedor, el fondo y el copy** de cada sitio: `TenantContext` (arranque), `ProtectedLayout` (puerta de auth), `Analytics`, `Settings`, `EmailTemplates` y los 3 paneles de gráficos (`QualityBarChart`, `RolesPieChart`, `TrendChart`).

Los ~14 spinners de botón y los inline **siguen con `Loader2`**: quedaron fuera de alcance a propósito.

### Las dos pantallas que mentían
- `AuthContext.jsx`: era `{!loading && children}` — **pantalla blanca** en toda la app hasta que respondía `/auth/me`.
- `useDashboard.jsx`: el reducer no tenía bandera de carga, así que `CandidatesTable` mostraba **"No encontramos a nadie"** y `StatsGrid` ceros mientras la base respondía.

## Carga por ruta (2026-11-29, `refactor/m0-engine-foundation`)
- `App.jsx` carga con `React.lazy` todas las páginas y los layouts `ProtectedLayout` y `SimpleLayout`. La landing (`LandingLayout` + `LandingPage`) sigue en el chunk inicial.
- Un solo `<Suspense>` envuelve las rutas; mientras llega el chunk se ve `VeeSpinner` a pantalla completa.
- JS inicial: 249 → 155 KB gzip. La landing ya no descarga el código del dashboard (recharts va en un chunk aparte).
- `/__engine`: banco de pruebas del motor 3D, **solo en desarrollo** ([[Landing_Motor3D]]).

## Landing nueva (2026-11-29, `refactor/m1-navbar-hero`)
- El navbar, el hero, Data (M2), Métricas (M3, con «Así puntúa» desde M4) el Comparador (M5) y el Digital Twin (M6) son los del prototipo (`client/src/landing/sections/`). La misión, Pricing y FAQ (M7) y el footer con el robot de partículas (M8) también. Orden final: Hero, Digital Twin, Métricas, Comparador, Data, Misión, Pricing, FAQ y pie. El fondo de partículas va detrás de todas ([[ADR_18_Campo_Particulas_Fondo]]). El navbar tiene tres modos (completo, compacto y escondido) y se esconde y reaparece como una Dynamic Island (M9, [[Landing_Motor3D]]). Los carteles sobre los títulos son un objeto propio de cada sección, con glifos de puntos (M10, `SectionTag`).
- `i18n.js`: el español va en el bundle; el inglés se carga diferido cuando es el idioma activo.
- El footer vive dentro del `<main>` de `LandingLayout` (comparte el contexto de apilado con el campo) y los botones flotantes (volver arriba y tema) son `landing/sections/FloatingActions`. `Deferred`, `Footer`, `ThemeController` y `ScrollToTopBtn` se borraron en M8. El tema se aplica antes del primer cuadro con un script en `index.html`.
- Se borraron `components/common/Navbar.jsx`, `components/landing/HeroSection.jsx` y `hooks/useActiveSection.js`, que solo usaba la landing.
- Chunks: el inicial lleva el navbar, el hero y el núcleo del driver (158.5 KB gzip). Van aparte, diferidos:
  - el motor (`LandingRuntime`);
  - Lenis;
  - la pantalla del teléfono;
  - el 3D (three).
- Detalle y mediciones en [[Landing_Motor3D]] → M1.
