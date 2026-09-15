---
tipo: protocolo
dominio: proyecto
estado: vigente
rama: fix/db-review-hardening
actualizado: 2026-09-15
tags: [veebot, memoria-agente, protocolo]
---

# 🤖 Protocolo del agente (memoria VeeBot)

> [!important] La carpeta `memory/` es la memoria del agente
> Vive en el repositorio y viaja con las ramas. Sirve a cualquier agente (Claude Code, Antigravity u otro). Todo agente la **lee antes de actuar** y la **actualiza después de decidir o cambiar algo**.

## 1. Orden de lectura
1. [[MOC_VeeBot]]: estado general y mapa.
2. La última entrada de [[Bitacora_refactor-db-structure]] (o de la bitácora de la rama activa).
3. Las notas del dominio que se va a tocar: tabla, flujo, ADR o hallazgo.
4. [[Migraciones_SQL]], si el trabajo implica SQL.

## 2. Jerarquía de verdad
1. **ADR y notas de tabla/flujo** de esta bóveda.
2. **Migraciones SQL** en `supabase/migrations/`, que deben coincidir con las notas.
3. **Código de la app**, que puede quedar desactualizado mientras dure la migración.

Si una migración contradice una nota, se corrige la que esté mal y se deja registrado en la bitácora. Nunca se deja la contradicción.

## 3. Reglas de escritura
- **Primero la nota, después el SQL o el código.** Si cambia el diseño, se edita la nota afectada y se registra en la bitácora.
- **Una idea por nota.** El nombre del archivo es el nombre del enlace (`[[Tabla_Candidatos]]`). Sin duplicados.
- **Enlazar siempre** tabla ↔ flujo ↔ ADR ↔ hallazgo ↔ rama: el grafo es la memoria.
- **Frontmatter obligatorio:** `tipo`, `dominio`, `estado`, `rama`, `actualizado`, `tags`. `rama` y `actualizado` indican dónde y cuándo se modificó la nota por última vez.
- **Estados:**
  - Diseño: `aprobado` → `implementado` → `verificado-local` (aplicado con el CLI local y contrastado con el catálogo; los tests que faltan se anotan en [[Checklist_Verificacion]]) → `verificado` (además, advisors de Supabase sobre un proyecto en la nube).
  - Hallazgos: `abierto` → `resuelto-en-modelo` → `cerrado`.
- **Marcas:** `(inf)` para datos inferidos del código; `🔁 Refinamiento` para cambios respecto de la nota aprobada.
- Las notas nuevas se crean con las plantillas de `99-Plantillas/`.

## 4. Prohibiciones
- ❌ **Nunca** ejecutar ni sugerir commits. Sí se permiten operaciones que no crean commits, como crear una rama o `merge --ff-only`.
- ❌ Nunca guardar secretos, tokens, contraseñas ni valores de `.env`; solo nombres de variables ([[Variables_Entorno]]).
- ❌ Nunca guardar datos personales de candidatos o usuarios.
- ❌ No ampliar el alcance de la rama. Lo que no le corresponde se anota en [[Ramas_Git]] como rama sugerida (`feature/*`, `fix/*`, `refactor/*`).

## 5. Al cerrar una sesión
- Añadir una entrada en la bitácora: fecha, rama, qué se hizo, archivos tocados, verificación y pendientes.
- Actualizar los estados en [[MOC_VeeBot]], [[Migraciones_SQL]] y [[Checklist_Verificacion]].
