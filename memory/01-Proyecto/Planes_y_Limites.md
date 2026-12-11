---
tipo: proyecto
dominio: billing
estado: vigente
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, planes, cuotas, producto]
---

# 💳 Planes y límites

## Planes (seed v1 de [[Tabla_Plans]])
| Plan | Precio | Roles legacy que mapea | Retención de candidatos |
|---|---|---|---|
| `starter` | USD 0 | Free, plan `demo` de tenants | 25 días; el tenant solo puede acortarla (🔁 R28) |
| `agency` | USD 29/mes | Premium, Agency, Agency Pro | Ilimitada, o la que fije el tenant |

## Límites: backend actual vs UI vs seed
| Métrica ([[Enums]] `quota_metric`) | Backend hoy | Qué promete la UI | Seed v1 ([[Tabla_Plan_Entitlements]]) |
|---|---|---|---|
| `ai_dashboard_queries` | 3 de por vida (Free) | "Análisis de IA básico" | starter: 3, `never` · agency: ilimitado |
| `twin_messages` | 3 turnos de por vida | "4 mensajes/chat" (Upgrade) · "Sin chat con candidatos" (Landing) | starter: 3, `never` · agency: ilimitado |
| `cv_uploads` | Sin límite | "5 CVs al mes" | starter: **ilimitado** 🔁 · agency: ilimitado |
| `comparisons` | Premium, Admin, Reclutador | Starter: "Sin comparador" | starter: deshabilitado · agency: ilimitado |
| `emails_sent` | Premium, Admin, Reclutador | Premium | starter: deshabilitado · agency: ilimitado |
| Exportación | Gratis ("AHORA ES GRATIS") | Starter: "Sin exportación" | No se mide |
| Analytics | Solo se bloquea en el frontend | Premium | No se mide (feature de UI) |

> [!warning] Decisiones de producto pendientes
> 1. `cv_uploads` de starter: el seed respeta el comportamiento real (ilimitado); la UI promete 5 al mes.
> 2. Twin: 3 turnos de por vida (backend) o 4 mensajes por chat (UI).
> 3. Exportación: gratis (código) o solo premium (Landing).
> 4. Bajada de agency a starter: los candidatos creados con agency tienen `expires_at` null y no vencen nunca. ¿Se les recalcula la retención de starter o se conservan? ([[Cron_y_Retencion]])
>
> [!note] Qué muestra la landing desde M7 (2026-12-07)
> La landing nueva solo promete lo que la base impone: 3 consultas al asistente y 3 mensajes con el Twin, retención de 25 días, comparador y correos solo en Agency. **No dice** "5 CVs al mes", "sin exportación" ni nombra un canal de soporte, porque son las decisiones 1 y 3 de arriba y el canal está sin confirmar. Cuando se decida, es cambiar `landing.pricing.*` ([[Landing_Motor3D]] → M7).
>
> Cambiar un límite es un `UPDATE` sobre [[Tabla_Plan_Entitlements]], sin tocar código: [[Cuota_Atomica]].

## Techo real: la cuota del proveedor de IA (medido el 2026-09-16)
Los límites de la tabla son de **producto**; el límite operativo lo pone el proveedor de IA.

- La subida escala bien: **12 CVs en 7,4 s** (0,62 s por CV) y `GET /candidates` respondió en **7 ms** durante el procesamiento, así que 100 CVs son ~60 s de subida.
- El scoring es el cuello: son **100 llamadas a la IA**. Con `gemini-2.5-flash` la cuota gratuita es de **20 requests por día**, así que el lote se clavaba: en la medición se analizó 1 de 12 y el resto quedó `rate_limited`.
- **Por eso el scoring pasó a `gemini-3.5-flash-lite`** (~1.000 req/día): los 100 CVs entran en una sola tanda. ⚠️ `gemini-2.5-flash-lite` **no sirve**: está retirado y responde 404 aunque siga listado ([[ADR_15_Proveedor_IA_Multi]]). Las features conversacionales pasaron a Groq, que tiene su propia cuota ([[ADR_15_Proveedor_IA_Multi]]).
- ⚠️ **Groq no sirve para el scoring masivo:** su cuota gratuita medida en los headers es de **8.000 tokens por minuto** y un CV cuesta ~2,5k, o sea ~3 CVs por minuto. Es el techo de tokens, no el de requests (1.000).
- Los mensajes **no se pierden**: si los dos proveedores se saturan, la cola pausa 60 s y reintenta ([[Colas_pgmq]]), así que los CVs se analizan a medida que la cuota se libera.

## Relacionado
[[ADR_03_Plan_vs_Rol]] · [[H10_Paywall_No_Atomico]] · [[H17_Roles_Premium_Inconsistentes]] · [[Lemon_Squeezy]] · [[Colas_pgmq]]
