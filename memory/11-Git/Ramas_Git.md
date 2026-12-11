---
tipo: git
dominio: git
estado: vigente
rama: chore/vercel-config
actualizado: 2026-12-08
tags: [veebot, git, ramas]
---

# 🌿 Ramas

> [!important] Regla
> Ni se ejecutan ni se sugieren commits ([[Protocolo_Agente]]). Todo lo que queda fuera del alcance se anota aquí como rama sugerida.

## Rama activa
| Rama | Base | Merge a | Alcance |
|---|---|---|---|
| `chore/vercel-config` | `dev` | `dev` | `client/vercel.json` para desplegar la landing en Vercel a modo de prueba: rewrite de SPA que deja dar 404 a los archivos que no existen, y caché larga para `assets/` ([[Despliegue_Vercel]], [[Bitacora_chore-vercel-config]]) |

## Integradas en `dev`
> Verificado con `git merge-base --is-ancestor`: **todas están contenidas en `dev`**. La columna "Tip" es el último commit de cada rama. Al 2026-12-08 el tip de `dev` es el merge de M7, `41b250f`.

| Rama | Tip | Alcance |
|---|---|---|
| `refactor/m10-navbar-twin-section-tags` | `a146360`, merge `3ecfa9a` | M10 de la landing: los links de las puntas de la isla del navbar dejan de quedar opacos y borrosos, el modelo de la cabeza del Digital Twin pierde los puntos sueltos del cuello y la barbilla de Carlos, y los carteles sobre los títulos pasan a ser un objeto propio de cada sección con glifos de puntos, y el modo claro pasa de un blanco parejo a una sala de color por sección ([[Landing_Motor3D]], [[Bitacora_refactor-m10-navbar-twin-section-tags]]) |
| `refactor/m9-navbar-island` | `fd4f761`, merge `44edc9a` | Navbar en tres modos, con la animación de la Dynamic Island al esconderse y mostrarse ([[Bitacora_refactor-m9-navbar-island]]) |
| `refactor/m8-footer-global-polish` | `2aa7d7e` | Footer con el robot de partículas, orden final de las secciones, botones flotantes, tema sin parpadeo, JSON-LD, limpieza de lo viejo y arreglo del layout del chat del Twin ([[Bitacora_refactor-m8-footer-global-polish]]). Mergeado en `dev` según el equipo; el `dev` local seguía en `41b250f` al empezar el M9 |
| `refactor/m7-pricing-faq-mission` | `8abeb74`, merge `41b250f` | Misión con la "V" de partículas, Pricing y FAQ (acordeón accesible) con textos respaldados por la base y el backend, y las formas `mark` y `calm` del fondo ([[Bitacora_refactor-m7-pricing-faq-mission]]) |
| `refactor/m6-digital-twin` | `8adf0d3`, `8ff463e`, merge `f5ac4a3` (PR #10) | Sección Digital Twin con la cabeza de partículas y la entrevista simulada, formas del fondo con chunk propio y regulador por umbral ([[Bitacora_refactor-m6-digital-twin]]) |
| `refactor/m5-comparator` | `d993d6f`, merge `a80c5a6` | Sección Comparador (iPhone fijo con la pantalla Versus AI entre las tarjetas), pantalla compartida con la Mac y forma *versus* del fondo ([[Bitacora_refactor-m5-comparator]]) |
| `refactor/m4-particle-field` | `e4dab05`, merge `86a2bee` (PR #7) | Fondo de partículas (un canvas 2D, zonas por sección, formas caos, tabla y órbita), calidad por tier y regulador de costo, y «Así puntúa» en lugar del bento ([[Bitacora_refactor-m4-particle-field]] · [[ADR_18_Campo_Particulas_Fondo]]) |
| `refactor/m3-metrics-mac3d` | `3be55d7`, merge `78e4fd4` (PR #6) | Sección Métricas con la MacBook y el dashboard, cierre de la Mac, pantalla animada con el scroll, rendimiento y textos en inglés diferidos ([[Bitacora_refactor-m3-metrics-mac3d]]) |
| `refactor/db-structure` | `0cfba2f`, merge `92fd52d` | 15 migraciones Supabase, RLS, funciones, datos de referencia, tests pgTAP, bóveda `memory/` y `supabase/config.toml` ([[Bitacora_refactor-db-structure]]) |
| `fix/db-review-hardening` | `f5f5d55`, merge `2939300` | Revisión post-suspensión: migración `20260915120000_review_hardening.sql` (🔁 R27–R30), 77 tests pgTAP e [[Inventario_Catalogo]] |
| `refactor/backend-supabase-data-layer` | `8723259` | Reescritura de `server/` sobre Supabase, checkpoints 2–5 ([[Bitacora_refactor-backend-supabase-data-layer]] · [[ADR_13_Acceso_Datos_Backend]] · [[ADR_14_Auth_Proxy_Transitorio]] · [[Contrato_API_Compat]] · [[H19_Runtime_Python_Divergente]]) |
| `refactor/ai-gateway-backend` | `0616bbf` | Parte C: las 4 pantallas consumen la IA del backend; sin `geminiClient.js` ni `VITE_GEMINI_API_KEY` ([[Bitacora_refactor-ai-gateway-backend]] · [[ADR_05_IA_Solo_Backend]]) |
| `refactor/m2-data-morph` | `b6023c7`, merge `992d293` (PR #5) | Sección Data: tabla → Excel → CSV ([[Bitacora_refactor-m2-data-morph]]) |
| `refactor/m1-navbar-hero` | `abf0e91`, merge `e8efd5a` (PR #4) | Navbar y hero del prototipo, con el iPhone de la ingesta ([[Bitacora_refactor-m1-navbar-hero]]) |
| `refactor/m0b-engine-without-r3f` | `e0f2f34`, merge `9f20cb8` (PR #3) | Motor 3D sin React Three Fiber: three imperativo, chunk 3D de 251.3 a 147.0 KB gzip con el mismo render ([[ADR_17_Motor_3D_Sin_R3F]], [[Bitacora_refactor-m0b-engine-without-r3f]]) |
| `refactor/m0-engine-foundation` | `cd8cce0`, merge `38f9178` (PR #2) | M0 del motor 3D de la landing: canvas único, loop bajo demanda, tiers, banco `/__engine` y code splitting por ruta ([[Landing_Motor3D]], [[ADR_16_Motor_3D_Landing]], [[Bitacora_refactor-m0-engine-foundation]]) |
| `feature/ui-spinner-v` | `8a635e9`, merge `e172aa6` | Spinner de marca (una "V" que se dibuja sola), los 8 estados de pantalla o sección completa y las dos banderas de carga que faltaban en `AuthContext` y `useDashboard` ([[Frontend_Paginas]] → Estados de carga) |
| `feature/docker-dev-local` | `e0a5b82`, merge `2748985` (PR #1) | Compose de desarrollo contra el Postgres local, sin credenciales de la nube ([[Entorno_Desarrollo]], [[Bitacora_feature-docker-dev-local]]) |
| `fix/docker-jwt-issuer` | `0dd54fe` | `SUPABASE_JWT_ISSUER` fijado en el compose, con aviso al arrancar y test ([[Variables_Entorno]]) |
| `fix/worker-resilience-and-ui` | `6328e3d` | Resiliencia del worker, ingesta concurrente, sidebar y un solo grupo en OrbStack ([[Colas_pgmq]] · [[Stack_Tecnologico]]) |
| `feature/ai-multi-provider` | `3664dba` | Proveedor de IA por feature con fallback cruzado; migraciones 17 y 18 ([[ADR_15_Proveedor_IA_Multi]] · [[Bitacora_feature-ai-multi-provider]]) |
| `fix/dockerignore-merge-markers` | `4a714a8` | El `.dockerignore` de la raíz arrastraba marcadores de conflicto sin resolver desde `87717da` (2026-04-22), único archivo del repo con ellos, más la puesta al día del registro de ramas |
| `feature/supabase-cloud-project` | `92cac2a` | Subida del esquema al proyecto hospedado `veebot-saas` (`uwbjwwrrncpnxideqbmd`): las 18 migraciones por `apply_migration` del MCP, [[Entorno_Nube]] y la conexión de la app verificada de punta a punta |

> [!note] Sin producción
> La versión con MongoDB no tiene usuarios reales. Por eso sus fallos no se parchean sobre Mongo: desaparecen al reescribir cada endpoint en la rama del backend.

## Correcciones posteriores a la integración
| Rama | Alcance |
|---|---|
| `fix/docker-jwt-issuer` (2026-09-16, integrada en `dev`) | El contenedor alcanza Supabase por `host.docker.internal`, pero GoTrue firma el `iss` con `127.0.0.1`: el onboarding devolvía 502 y todo lo autenticado 401. El `docker-compose.yml` fija `SUPABASE_JWT_ISSUER`, `main.py` avisa al arrancar si no coinciden y hay un test que lo verifica ([[Variables_Entorno]]) |
| `fix/worker-resilience-and-ui` (2026-09-16, integrada en `dev`) | Cinco arreglos surgidos de usar la app: **(1)** el worker moría con `PoolTimeout` y dejaba las 4 colas sin consumidor (aislamiento por cola + pool a 20); **(2)** `ai_scoring` reintentaba para siempre un tenant borrado (`ForeignKeyViolation`) y ahora descarta; **(3)** backoff de 60 s ante 429 en vez de quemar cuota ([[Colas_pgmq]]); **(4)** la ingesta corría `pypdf` y el chunking en el event loop y en serie — ahora con `to_thread` y concurrencia 8 (12 CVs en 7,4 s); **(5)** el sidebar mostraba el UUID del JWT en lugar del nombre y el botón "Ser Premium" no navegaba; **(6)** OrbStack mostraba **dos grupos** porque Compose pasa el nombre de proyecto a minúsculas y el CLI de Supabase respeta el `project_id` tal cual — se unificó en `veebot_saas` y se agregó el `Makefile` ([[Stack_Tecnologico]]) |
| `feature/ai-multi-provider` (2026-09-16, integrada en `dev`; tip `3664dba`) | La cuota gratuita de Gemini (20 req/día) clavaba el scoring al 20 %. Se agrega `provider` a [[Tabla_Prompt_Templates]], un gateway de Groq y un router con fallback cruzado: scoring en `gemini-3.5-flash-lite` (llega a 100 CVs), conversacional en `openai/gpt-oss-120b`. Incluye el arreglo de una carrera del worker: registrar un fallo de IA para un tenant ya borrado tumbaba el handler y el mensaje giraba para siempre ([[ADR_15_Proveedor_IA_Multi]] · [[Colas_pgmq]] · [[Bitacora_feature-ai-multi-provider]]) |
| `fix/dockerignore-merge-markers` (2026-09-16) | El `.dockerignore` de la raíz arrastraba **marcadores de conflicto sin resolver** desde el merge `87717da` (2026-04-22), y era el único archivo del repo con ellos. El lado HEAD era un superconjunto estricto del otro, así que la resolución conserva `.agents/` y `skills-lock.json` (existen, no están trackeados y ya figuran en `.gitignore`). Hoy el archivo es **inerte** —el único contexto de build es `./server`, donde manda `server/.dockerignore`— pero queda correcto por si se buildea desde la raíz |

## Absorbidas por `refactor/backend-supabase-data-layer`
> ✅ **Al 2026-09-16 estos hallazgos están cerrados** en los checkpoints 3–5 ([[Bitacora_refactor-backend-supabase-data-layer]]): ninguna de estas ramas hace falta. La parte de frontend de `refactor/ai-gateway-backend` también está hecha e integrada.

| Rama que ya no se abre | Hallazgos |
|---|---|
| `fix/secure-password-reset` | [[H03_Escalada_Privilegios_y_Reset]] |
| `fix/profile-role-escalation` | [[H03_Escalada_Privilegios_y_Reset]] |
| `fix/candidate-idor` | [[H02_IDOR_Endpoints]] |
| `fix/email-html-escaping` | [[H18_HTML_Injection_Emails]] |
| `feature/vector-chunking-rag` | [[H05_Colision_IDs_Pinecone]] · [[H06_Vectores_Huerfanos]] · [[H07_Truncado_MiniLM]] |
| `feature/lemonsqueezy-subscription-lifecycle` | [[H11_Webhook_Sin_Degradacion]] |
| Parte servidor de `refactor/ai-gateway-backend` | [[H04_Score_Falsificable]] · [[H09_Bug_chat_as_candidate]] |

## Ramas sugeridas (siguen pendientes)
| Rama | Alcance | Hallazgos |
|---|---|---|
| `feature/supabase-auth-integration` | supabase-js en el frontend, login/signup y sesión entre subdominios; retira el proxy temporal de auth del backend | [[ADR_01_Supabase_Auth]] · [[ADR_14_Auth_Proxy_Transitorio]] |
| `feature/email-provider` | Proveedor transaccional + `email_events` | [[Flujo_Emails]] |
| `fix/analytics-date-parsing` | Fechas ISO en Analytics (el backend ya expone `created_at` ISO) | [[H14_Fechas_Sin_Anio]] |
| `feature/plan-entitlements-ui` | El frontend lee los entitlements en vez de listas de roles | [[H17_Roles_Premium_Inconsistentes]] |
| `fix/contact-rate-limit` | Rate limit o captcha en `/contact` | [[Tabla_Contact_Submissions]] |
| `fix/candidate-analyses-document-index` | El FK `candidate_analyses_document_fk` es `(tenant_id, document_id, candidate_id)` pero `candidate_analyses_document_idx` solo cubre `(tenant_id, document_id)`: queda sin índice que lo cubra. Lo detectó el advisor de rendimiento de Supabase al subir el esquema; el hueco existe igual en local | Detectado el 2026-09-17 ([[Entorno_Nube]] · [[Indices]]) |
| `fix/eslint-react-doctor-plugin` | `npm run lint` falla en **36 archivos** con `Definition for rule 'react-doctor/…' was not found`: las directivas `eslint-disable` referencian un plugin que no está en `eslint.config.js` ni en `package.json`. Hay que instalarlo o quitar las directivas | Detectado el 2026-09-16 en la Parte C ([[Bitacora_refactor-ai-gateway-backend]]) |
| `perf/latencia-nube` | **La causa real de la lentitud percibida**, no el spinner. Medir la ida y vuelta por el pooler de `us-east-1`, revisar N+1 en el listado de candidatos y cerrar el índice compuesto que ya falta | 2026-09-17 ([[Entorno_Nube]] · [[Indices]]) |
| `fix/tailwind-brand-default` | `bg-brand`, `text-brand` y `text-brand-secondary/60` **no generan CSS**: el objeto `brand` de `tailwind.config.js` no tiene clave `DEFAULT`. Se usan en 6 archivos (`DashboardHeader`, `TenantLogo`, `SidebarHeader`, `Sidebar`, `SidebarFooter`) | 2026-09-17 |
| `fix/dead-animation-classes` | 6 clases `animate-*` referenciadas en ~15 archivos y **definidas en ningún lado** (`animate-spin-slow`, `animate-gradient-x`, `animate-pulse-slow`, `animate-shine-slow`, `animate-blob`, `animate-in`); además `.animate-float-1/2` está definida **dos veces** en `index.css` | 2026-09-17 |
| `fix/candidates-table-ref-muerto` | `Dashboard.jsx` pasa `ref={tableRef}` a `CandidatesTable`, pero el componente **no desestructura `ref`**: el ref nunca se conecta | 2026-09-17 |
| `fix/settings-opaque-spinner` | `Settings.jsx:441` gira un anillo **sin segmento transparente**, así que el giro es invisible. Quedó fuera del alcance de [[Frontend_Paginas]] → Estados de carga (solo pantallas completas) | 2026-09-17 |
| `fix/navbar-marca-ajena` | `Navbar.jsx:271-273` declara `alt` y `aria-label` con el nombre de **otra marca** ("Axon Crafts") en el logo de la landing | 2026-09-17 |
| `fix/importdata-status-msg` | `ImportData.jsx` calcula 4 mensajes de estado ("Subiendo archivos…", "Analizando N CVs…"…) que **nunca se renderizan**: el panel muestra siempre el texto fijo | 2026-09-17 |
| `fix/aria-label-boilerplate` | ~100 `aria-label="Interactive control"` genéricos, incluso sobre un `<aside>`. No describen nada y ensucian el árbol de accesibilidad | 2026-09-17 |
| `docs/readme-post-migracion` | El `README.md` sigue describiendo MongoDB, `server/routes/`, `server/services/`, `security.py`, `init_db.py` y un `.env` dentro de `server/`: nada de eso existe tras la migración | 2026-09-17 |
