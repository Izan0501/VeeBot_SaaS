---
tipo: git
dominio: git
estado: vigente
rama: refactor/db-structure
actualizado: 2026-09-15
tags: [veebot, git, ramas]
---

# 🌿 Ramas

> [!important] Regla
> Ni se ejecutan ni se sugieren commits ([[Protocolo_Agente]]). Todo lo que queda fuera del alcance se anota aquí como rama sugerida.

## Rama activa
| Rama | Base | Merge a | Alcance |
|---|---|---|---|
| `refactor/db-structure` | `dev` (`bd9b667`) | `dev` | Migraciones Supabase, RLS, funciones, datos de referencia, tests pgTAP, bóveda `memory/` y `supabase/config.toml` ([[Bitacora_refactor-db-structure]]) |

## Ramas sugeridas
| Rama | Alcance | Hallazgos |
|---|---|---|
| `fix/secure-password-reset` | Eliminar `/auth/reset-password-direct` y `/auth/verify-email` | [[H03_Escalada_Privilegios_y_Reset]] |
| `fix/profile-role-escalation` | Quitar `role` de `UserProfileUpdate` y de Settings | [[H03_Escalada_Privilegios_y_Reset]] |
| `fix/candidate-idor` | Verificar pertenencia en compare, simulate, send-report y send-candidate | [[H02_IDOR_Endpoints]] |
| `refactor/ai-gateway-backend` | Gemini solo en FastAPI; retirar `VITE_GEMINI_API_KEY`, `VITE_GROQ_API_KEY` y `groq-sdk` | [[H04_Score_Falsificable]] · [[H09_Bug_chat_as_candidate]] · [[H16_Gemini_Config_Ignorada]] |
| `feature/supabase-auth-integration` | supabase-js, login/signup, sesión entre subdominios | [[ADR_01_Supabase_Auth]] |
| `refactor/backend-supabase-data-layer` | Reemplazar pymongo; cliente de usuario + cliente de sistema | [[Integridad_Service_Role]] |
| `feature/vector-chunking-rag` | Chunking, worker `vector_sync`, reconciliación, RAG | [[H05_Colision_IDs_Pinecone]] · [[H06_Vectores_Huerfanos]] · [[H07_Truncado_MiniLM]] |
| `feature/email-provider` | Proveedor transaccional + `email_events` | [[Flujo_Emails]] |
| `fix/email-html-escaping` | Escapar HTML en los tres envíos | [[H18_HTML_Injection_Emails]] |
| `fix/analytics-date-parsing` | Fechas ISO en API y Analytics | [[H14_Fechas_Sin_Anio]] |
| `feature/lemonsqueezy-subscription-lifecycle` | Estados de la suscripción e idempotencia | [[H11_Webhook_Sin_Degradacion]] |
| `feature/plan-entitlements-ui` | El frontend lee los entitlements en vez de listas de roles | [[H17_Roles_Premium_Inconsistentes]] |
| `fix/contact-rate-limit` | Rate limit o captcha en `/contact` | [[Tabla_Contact_Submissions]] |
