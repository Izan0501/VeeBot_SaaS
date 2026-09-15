---
tipo: hallazgo
dominio: seguridad
severidad: critica
estado: resuelto-en-modelo
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, hallazgo, idor]
---

# H02 · IDOR: candidatos buscados solo por `_id`

## Evidencia
| Endpoint | Archivo |
|---|---|
| POST `/analyze/compare` | `features.py:171-172` |
| POST `/simulate/chat` | `features.py:221` |
| POST `/premium/send-report` | `communications.py:121` |
| POST `/email/send-candidate` (además cambia `status`) | `communications.py:234,241-245` |

## Impacto
Cualquier usuario autenticado que conozca un ObjectId puede leer, comparar o enviar por email datos de candidatos de otros usuarios o tenants, y cambiarles el estado.

## Resolución en el modelo
- RLS por tenant ([[RLS_Patrones]]).
- El backend accede con el JWT del usuario ([[Integridad_Service_Role]]).

## Rama sugerida
`fix/candidate-idor` ([[Ramas_Git]]): mitigación inmediata en el código actual.
