---
tipo: proyecto
dominio: proyecto
estado: vigente
rama: refactor/db-structure
actualizado: 2026-09-14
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
