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
> Cambiar un límite es un `UPDATE` sobre [[Tabla_Plan_Entitlements]], sin tocar código: [[Cuota_Atomica]].

## Relacionado
[[ADR_03_Plan_vs_Rol]] · [[H10_Paywall_No_Atomico]] · [[H17_Roles_Premium_Inconsistentes]] · [[Lemon_Squeezy]]
