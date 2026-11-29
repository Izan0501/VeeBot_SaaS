---
tipo: bitacora
dominio: git
estado: vigente
rama: refactor/m0-engine-foundation
actualizado: 2026-11-29
tags: [veebot, bitacora, frontend, landing, 3d]
---

# Bitácora — rama `refactor/m0-engine-foundation`

## 2026-11-29
- **Qué se hizo:** Base del motor 3D de la landing, sin cambios visibles ([[Landing_Motor3D]], [[ADR_16_Motor_3D_Landing]]).
  - Canvas único con vistas por *scissor*, loop único con render bajo demanda y pantallas DOM proyectadas.
  - Calidad por tier y banco de pruebas `/__engine`, solo en desarrollo.
  - Code splitting por ruta en `App.jsx`.
- **Archivos:**
  - `client/src/landing/**` (nuevo), `client/tsconfig.json` (nuevo), `docs/prototype-engine3d/` (nuevo).
  - `client/src/App.jsx`, `client/vite.config.js`, `client/package.json`, `client/package-lock.json`.
- **Verificación:**
  - Typecheck en verde; lint con los mismos 275 problemas previos, ninguno nuevo; build en verde, sin three en ningún chunk de producción.
  - JS inicial 249 → 155 KB gzip. LCP (mediana de 3, CPU 4×): escritorio 1.70 → 1.42 s, móvil con 4G lento 2.85 → 2.39 s. CLS 0.
  - Banco de pruebas en Chromium sin GPU:
    - un canvas, 0 renders en reposo (tier bajo) y 0 reflows forzados en un scroll completo con Lenis;
    - iPhone en 30 draw calls, Mac en 11;
    - tiers, `no3d`, `reduced-motion` y `poster` verificados;
    - paridad con el prototipo medida por regiones.
- **Bugs encontrados y corregidos:**
  - `FrameDriver` agendaba un rAF extra si se llamaba a `wake()` durante el cuadro, y los cuadros se multiplicaban.
  - three r163+ ignora el `envMapIntensity` de cada material con `scene.environment`: el entorno pasó a cada material.
  - El `<Canvas>` de R3F re-medía su contenedor en cada scroll: `resize={{ scroll: false }}`.
  - `position: sticky` crea contexto de apilado y el canvas tapaba las pantallas de las etapas *pinned*: contrato `.st-sticky`.
- **Pendientes:**
  - Medir FPS y draw calls en hardware real (procedimiento en [[Landing_Motor3D]]).
  - ~~Decidir si se mantiene R3F (≈106 KB gzip más en el chunk 3D).~~ Se quitó: [[Bitacora_refactor-m0b-engine-without-r3f]].
  - ~~Decisión 7: sidebar de la Mac del showcase (antes de M3).~~ Decidido: el sidebar nuevo del prototipo.
  - Alinear [[Protocolo_Agente]] y [[Ramas_Git]] con la regla de recomendar commits sin ejecutarlos.
