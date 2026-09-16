---
tipo: git
dominio: git
estado: vigente
rama: refactor/backend-supabase-data-layer
actualizado: 2026-09-15
tags: [veebot, git, ramas]
---

# 🌿 Ramas

> [!important] Regla
> Ni se ejecutan ni se sugieren commits ([[Protocolo_Agente]]). Todo lo que queda fuera del alcance se anota aquí como rama sugerida.

## Rama activa
| Rama | Base | Merge a | Alcance |
|---|---|---|---|
| `refactor/backend-supabase-data-layer` | `dev` (`47fa552`) | `dev`, en la misma ventana que `refactor/ai-gateway-backend` | Reescritura de `server/` sobre Supabase ([[Bitacora_refactor-backend-supabase-data-layer]] · [[ADR_13_Acceso_Datos_Backend]] · [[ADR_14_Auth_Proxy_Transitorio]] · [[Contrato_API_Compat]] · [[H19_Runtime_Python_Divergente]]) |

## Integradas en `dev`
| Rama | Commits | Alcance |
|---|---|---|
| `refactor/db-structure` | `0cfba2f`, merge `92fd52d` | 15 migraciones Supabase, RLS, funciones, datos de referencia, tests pgTAP, bóveda `memory/` y `supabase/config.toml` ([[Bitacora_refactor-db-structure]]) |
| `fix/db-review-hardening` | `f5f5d55`, merge `2939300` | Revisión post-suspensión: migración `20260915120000_review_hardening.sql` (🔁 R27–R30), 77 tests pgTAP e [[Inventario_Catalogo]] |

## Próximas ramas (decididas por el usuario el 2026-09-15)
| Rama | Base | Alcance |
|---|---|---|
| `refactor/ai-gateway-backend` | Apilada sobre la rama del backend | **Solo frontend:** ImportData, Dashboard, DigitalTwin y Comparator pasan a usar la IA del backend; se retiran `geminiClient.js`, `VITE_GEMINI_API_KEY` y `groq-sdk`. Se integra en `dev` junto con el backend ([[ADR_05_IA_Solo_Backend]] · [[H16_Gemini_Config_Ignorada]]). **Lista para empezar** desde el 2026-09-16: los endpoints de IA que consume el frontend ya existen ([[Bitacora_refactor-backend-supabase-data-layer]]) |

> [!note] Sin producción
> La versión con MongoDB no tiene usuarios reales. Por eso sus fallos no se parchean sobre Mongo: desaparecen al reescribir cada endpoint en la rama del backend.

## Absorbidas por `refactor/backend-supabase-data-layer`
> ✅ **Al 2026-09-16 estos hallazgos están cerrados** en los checkpoints 3–5 ([[Bitacora_refactor-backend-supabase-data-layer]]): ninguna de estas ramas hace falta. La parte de frontend de `refactor/ai-gateway-backend` sigue pendiente.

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
| `fix/eslint-react-doctor-plugin` | `npm run lint` falla en **36 archivos** con `Definition for rule 'react-doctor/…' was not found`: las directivas `eslint-disable` referencian un plugin que no está en `eslint.config.js` ni en `package.json`. Hay que instalarlo o quitar las directivas | Detectado el 2026-09-16 en la Parte C ([[Bitacora_refactor-ai-gateway-backend]]) |
