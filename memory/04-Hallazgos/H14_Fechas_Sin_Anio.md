---
tipo: hallazgo
dominio: proyecto
severidad: baja
estado: abierto
rama: refactor/db-structure
actualizado: 2026-09-14
tags: [veebot, hallazgo, analytics]
---

# H14 · Fechas sin año en la API

## Evidencia
- `date: upload_date.strftime("%d/%m %H:%M")` (`database.py:61`).
- `parseDate` asume el año actual (`client/src/utils/analyticsUtils.js:17-27`).
- `trendData` usa el primer nombre como etiqueta del eje X (`Analytics.jsx:120-124`).

## Impacto
Al cambiar de año, Analytics filtra y ordena mal.

## Resolución
- [[Vista_Candidate_List]] devuelve `timestamptz` en ISO 8601.
- Rama `fix/analytics-date-parsing` ([[Ramas_Git]]).
