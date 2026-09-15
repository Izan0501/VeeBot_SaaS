---
tipo: git
dominio: git
estado: vigente
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, git, ramas]
---

# 🌿 Ramas

> [!important] Regla
> Ni se ejecutan ni se sugieren commits ([[Protocolo_Agente]]). Todo lo que queda fuera del alcance se anota aquí como rama sugerida.

## Rama activa
| Rama | Base | Merge a | Alcance |
|---|---|---|---|
| `fix/db-review-hardening` | `dev` (`92fd52d`) | `dev` | Correcciones de la revisión post-suspensión: migración `20260915120000_review_hardening.sql` (🔁 R27–R30), tests pgTAP, [[Inventario_Catalogo]], [[H19_Runtime_Python_Divergente]] y ajustes de la bóveda ([[Bitacora_refactor-db-structure]]) |

## Integradas en `dev`
| Rama | Commits | Alcance |
|---|---|---|
| `refactor/db-structure` | `0cfba2f`, merge `92fd52d` (2026-09-15, hecho por el usuario) | 15 migraciones Supabase, RLS, funciones, datos de referencia, tests pgTAP, bóveda `memory/` y `supabase/config.toml` |

## Próximas ramas (decididas por el usuario el 2026-09-15)
| Rama | Base | Alcance |
|---|---|---|
| `refactor/backend-supabase-data-layer` | `dev`, después de que el usuario integre `fix/db-review-hardening` | Reescritura de `server/` sobre Supabase: datos con RLS por transacción, JWT verificado por JWKS, proxy temporal de auth, IA solo en el backend, chunking y workers de colas, Lemon Squeezy y emails ([[Integridad_Service_Role]] · [[Backend_Endpoints]] · [[H19_Runtime_Python_Divergente]]) |
| `refactor/ai-gateway-backend` | Apilada sobre la rama del backend | **Solo frontend:** ImportData, Dashboard, DigitalTwin y Comparator pasan a usar la IA del backend; se retiran `geminiClient.js`, `VITE_GEMINI_API_KEY` y `groq-sdk`. Se integra en `dev` junto con el backend ([[ADR_05_IA_Solo_Backend]] · [[H16_Gemini_Config_Ignorada]]) |

> [!note] Sin producción
> La versión con MongoDB no tiene usuarios reales. Por eso sus fallos no se parchean sobre Mongo: desaparecen al reescribir cada endpoint en la rama del backend.

## Absorbidas por `refactor/backend-supabase-data-layer`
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
| `feature/supabase-auth-integration` | supabase-js en el frontend, login/signup y sesión entre subdominios; retira el proxy temporal de auth del backend | [[ADR_01_Supabase_Auth]] |
| `feature/email-provider` | Proveedor transaccional + `email_events` | [[Flujo_Emails]] |
| `fix/analytics-date-parsing` | Fechas ISO en Analytics (el backend ya expone `created_at` ISO) | [[H14_Fechas_Sin_Anio]] |
| `feature/plan-entitlements-ui` | El frontend lee los entitlements en vez de listas de roles | [[H17_Roles_Premium_Inconsistentes]] |
| `fix/contact-rate-limit` | Rate limit o captcha en `/contact` | [[Tabla_Contact_Submissions]] |
