---
tipo: indice
dominio: proyecto
estado: vigente
rama: feature/ui-spinner-v
actualizado: 2026-09-17
tags: [veebot, moc, memoria-agente]
aliases: [Home, Inicio, Mapa VeeBot]
---

# 🧭 MOC · VeeBot_SaaS

> [!info] Punto de entrada de la memoria
> Esta bóveda es la **memoria persistente de los agentes** y la **fuente única de verdad** de la migración MongoDB → Supabase (PostgreSQL 17). Antes de trabajar, sigue el [[Protocolo_Agente]].

## Estado de la migración
| Fase | Estado | Dónde |
|---|---|---|
| Análisis del repositorio y diseño | ✅ Aprobado (2026-09-14) | [[ADR_01_Supabase_Auth]] · [[RLS_Matriz]] |
| Bóveda Obsidian (esta memoria) | ✅ Creada | [[Bitacora_refactor-db-structure]] |
| Migraciones DDL/DML | ✅ **18 migraciones** integradas en `dev`: las 16 de la revisión 🔁 R27–R30, más la 17 y la 18 del proveedor de IA | [[Migraciones_SQL]] |
| Verificación local (Supabase CLI + pgTAP) | ✅ 77/77 pgTAP · lint sin errores · E2E con GoTrue y Data API OK · vista 15 ms con 10k filas | [[Checklist_Verificacion]] · [[Inventario_Catalogo]] |
| Backend sobre Supabase | ✅ `refactor/backend-supabase-data-layer`, integrada en `dev`: checkpoints 2–5 (core, auth/candidatos, IA y workers, emails/pagos/Docker) · sin nada de Mongo | [[Bitacora_refactor-backend-supabase-data-layer]] · [[Arquitectura_Backend]] |
| IA del frontend | ✅ `refactor/ai-gateway-backend`, integrada en `dev`: las 4 pantallas usan los endpoints del backend, sin `geminiClient.js` ni `VITE_GEMINI_API_KEY` | [[Bitacora_refactor-ai-gateway-backend]] · [[Frontend_Paginas]] |
| Proveedor de IA (Gemini + Groq) | ✅ `feature/ai-multi-provider`, integrada en `dev`: `provider` por feature con fallback cruzado; scoring en `gemini-3.5-flash-lite` y conversacional en `openai/gpt-oss-120b`, **los dos probados contra la API real**. **92 tests** · 77/77 pgTAP | [[ADR_15_Proveedor_IA_Multi]] · [[Bitacora_feature-ai-multi-provider]] |
| Entorno local en un solo grupo | ✅ OrbStack muestra **14 contenedores** bajo el proyecto `veebot_saas` (12 de Supabase + `server` + `worker`) | [[Stack_Tecnologico]] |
| Spinner de marca y estados de carga | ✅ `feature/ui-spinner-v`: una "V" que se dibuja sola en los **8 estados de pantalla/sección completa**, más las **dos banderas de carga que faltaban** — la app quedaba en blanco y el dashboard mostraba un vacío falso mientras la nube respondía | [[Frontend_Paginas]] · [[Bitacora_feature-ui-spinner-v]] |

## 1 · Proyecto
- [[Stack_Tecnologico]]: monorepo, dependencias e infraestructura.
- [[Backend_Endpoints]]: rutas FastAPI, colecciones actuales y tablas destino.
- [[Arquitectura_Backend]]: capas de `server/` (core, domain, integrations, repositories), reglas y tests.
- [[Contrato_API_Compat]]: respuestas que el backend reescrito mantiene para el frontend actual.
- [[Frontend_Paginas]]: páginas React, APIs que usan y datos.
- [[Landing_Motor3D]]: motor 3D y fondo de partículas de la landing (canvas único, tiers, módulos M0–M8).
- [[Variables_Entorno]]: nombres de variables (nunca valores).
- [[Planes_y_Limites]]: planes, cuotas y decisiones de producto pendientes.

## 2 · Decisiones (ADR)
[[ADR_01_Supabase_Auth]] · [[ADR_02_Tenant_Obligatorio]] · [[ADR_03_Plan_vs_Rol]] · [[ADR_04_Visibilidad_Pool_Chats_Privados]] · [[ADR_05_IA_Solo_Backend]] · [[ADR_06_FKs_Compuestas]] · [[ADR_07_Estado_Descompuesto]] · [[ADR_08_Postgres_Fuente_de_Verdad]] · [[ADR_09_Settings_por_Tenant]] · [[ADR_10_Esquemas]] · [[ADR_11_Claves_y_JWT]] · [[ADR_12_Nomenclatura]] · [[ADR_13_Acceso_Datos_Backend]] · [[ADR_14_Auth_Proxy_Transitorio]] · [[ADR_15_Proveedor_IA_Multi]] · [[ADR_16_Motor_3D_Landing]] · [[ADR_17_Motor_3D_Sin_R3F]] · [[ADR_18_Campo_Particulas_Fondo]]

## 3 · Estado actual (MongoDB)
[[Mongo_tenants]] · [[Mongo_users]] · [[Mongo_candidates]] · [[Mongo_chats]] · [[Mongo_twins_chat]] · [[Mongo_user_usage]] · [[Pinecone_Actual]] · [[Gemini_Actual]] · [[Email_Actual]]

## 4 · Hallazgos
| Seguridad | Datos / IA | Producto / Operación |
|---|---|---|
| [[H01_Aislamiento_por_user_id]] | [[H05_Colision_IDs_Pinecone]] | [[H10_Paywall_No_Atomico]] |
| [[H02_IDOR_Endpoints]] | [[H06_Vectores_Huerfanos]] | [[H11_Webhook_Sin_Degradacion]] |
| [[H03_Escalada_Privilegios_y_Reset]] | [[H07_Truncado_MiniLM]] | [[H12_Retencion_Incompleta]] |
| [[H04_Score_Falsificable]] | [[H08_Texto_CV_Perdido]] | [[H13_Subdominios_Reservados]] |
| [[H18_HTML_Injection_Emails]] | [[H09_Bug_chat_as_candidate]] | [[H14_Fechas_Sin_Anio]] |
|  | [[H16_Gemini_Config_Ignorada]] | [[H15_Divergencia_Git]] · [[H17_Roles_Premium_Inconsistentes]] |
|  |  | [[H19_Runtime_Python_Divergente]] |

## 5 · Modelo de datos
- **Transversal:** [[ERD]] · [[Convenciones]] · [[Enums]] · [[Relaciones_y_Cascadas]] · [[Indices]]
- **Tenancy:** [[Tabla_Tenants]] · [[Tabla_Tenant_Branding]] · [[Tabla_Tenant_Settings]] · [[Tabla_Profiles]] · [[Tabla_Tenant_Memberships]] · [[Tabla_Tenant_Invitations]] · [[Tabla_Reserved_Subdomains]]
- **Billing:** [[Tabla_Plans]] · [[Tabla_Plan_Entitlements]] · [[Tabla_Subscriptions]] · [[Tabla_Billing_Webhook_Events]] · [[Tabla_Usage_Counters]]
- **Candidatos:** [[Tabla_Candidatos]] · [[Tabla_Candidate_Documents]] · [[Tabla_Candidate_Document_Chunks]] · [[Tabla_Candidate_Stage_Events]] · [[Vista_Candidate_List]]
- **IA:** [[Tabla_Vector_Indexes]] · [[Tabla_Prompt_Templates]] · [[Tabla_AI_Requests]] · [[Tabla_Candidate_Analyses]] · [[Tabla_Skills]] · [[Tabla_Candidate_Skills]] · [[Tabla_Versus_AI]] · [[Tabla_Comparison_Advantages]] · [[Tabla_AI_Conversations]] · [[Tabla_AI_Messages]]
- **Email y entrevistas:** [[Tabla_Entrevistas]] · [[Tabla_Plantillas_Email]] · [[Tabla_Email_Messages]] · [[Tabla_Email_Events]]
- **Plataforma:** [[Tabla_Audit_Logs]] · [[Tabla_Contact_Submissions]]

## 6 · Seguridad
[[RLS_Base_y_Grants]] · [[RLS_Matriz]] · [[RLS_Patrones]] · [[Auth_Hook_y_RPCs]] · [[Storage_Buckets_y_Politicas]] · [[Integridad_Service_Role]]

## 7 · IA y vectores
[[Contrato_Pinecone]] · [[Pipeline_Vectorial]] · [[Flujo_Scoring]] · [[Flujo_Digital_Twin]] · [[Flujo_Versus_AI]] · [[Flujo_Asistente_Dashboard]] · [[Cuota_Atomica]]

## 8 · Integraciones
[[Flujo_Emails]] · [[Lemon_Squeezy]]

## 9 · Operación
[[Colas_pgmq]] · [[Cron_y_Retencion]] · [[Entorno_Nube]] · [[Entorno_Desarrollo]] · [[Despliegue_Vercel]]

## 10 · Migración de datos
[[Mapeo_Mongo_SQL]] · [[ETL_Runbook]]

## 11 · Git
[[Ramas_Git]] · [[Bitacora_refactor-db-structure]] · [[Bitacora_refactor-backend-supabase-data-layer]] · [[Bitacora_refactor-ai-gateway-backend]] · [[Bitacora_feature-ai-multi-provider]] · [[Migraciones_SQL]]

## 12 · Verificación
[[Checklist_Verificacion]] · [[Inventario_Catalogo]]
