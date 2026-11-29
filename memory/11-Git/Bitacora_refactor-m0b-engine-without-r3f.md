---
tipo: bitacora
dominio: git
estado: vigente
rama: refactor/m0b-engine-without-r3f
actualizado: 2026-11-29
tags: [veebot, bitacora, frontend, landing, 3d]
---

# Bitácora — rama `refactor/m0b-engine-without-r3f`

## 2026-11-29
- **Qué se hizo:** el motor 3D deja React Three Fiber y pasa a three imperativo ([[ADR_17_Motor_3D_Sin_R3F]]). Sin cambios visibles.
  - Ciclo de vida propio (`Engine3D`).
  - Niveles de material intercambiables en runtime.
  - Monitor de FPS propio (`fpsMonitor`).
- **Archivos:**
  - Nuevos: `client/src/landing/engine/Engine3D.ts`, `client/src/landing/engine/fpsMonitor.ts`.
  - Motor: `client/src/landing/engine/{SceneRoot.tsx, Stage.ts, ProjectedScreen.ts, FrameDriver.ts, layout.ts, stageSlots.ts, debug.ts, quality.ts, engine.css}`.
  - Modelos: `client/src/landing/three/{materials.ts, phone.ts, mac.ts}`.
  - Banco de pruebas: `client/src/landing/dev/EngineLab.tsx`.
  - Dependencias: `client/package.json`, `client/package-lock.json`.
- **Verificación** (Chromium sin GPU con SwiftShader, salvo que se indique otra cosa):
  - **Chunk 3D aislado**: 251.3 → 147.0 KB gzip.
  - **Paridad, tier alto**: capturas idénticas píxel a píxel a las de R3F (diferencia máxima 0) en hero, comparador y Mac. Contra el prototipo, las mismas medias por región que en M0.
  - **StrictMode**: 1 motor y 1 canvas.
  - **Cambio de ruta, una vez y 20 idas y vueltas**:
    - 0 motores y 0 canvas;
    - listeners de `window` y `document` iguales a los de `/`;
    - observers desconectados y `data-tier` borrado;
    - sin avisos de "Too many active WebGL contexts".
  - **GPU al desmontar**: geometrías 0, programas 0, texturas 0. Después de renderizar queda 1 textura: la LUT DFG de three, un singleton del módulo que se libera con el contexto.
  - **HMR** de `Engine3D.ts`, `labControllers.ts` y `FrameDriver.ts`: se actualizan en caliente, con 1 motor y los mismos listeners.
  - **Resize**: a los 60 ms el búfer sigue igual; a los 460 ms ya tiene el tamaño nuevo.
  - **DPR por tier** (pantalla de 2×): bajo 1, medio 1.5, alto 2, con búfer = tamaño CSS × DPR.
  - **Alineación al píxel**: con pantallas de 1.25× y 1.5×, las vistas coinciden al píxel con el DOM (Δ 0) en 4 posiciones de scroll.
  - **Contexto perdido**: si se restaura, la escena se reconstruye; si no, `data-no3d` a los 3 s.
  - **Monitor de FPS**:
    - Con SwiftShader bajó solo: DPR 2 → 1.5 → 1, materiales glass → none, efectos off.
    - Programas (5), draw calls y triángulos constantes en cada paso.
    - La subida se verificó paso a paso con `__veebot.adapt(1)` y la histéresis, con intervalos sintéticos.
  - **Tiers**: bajo, 0 renders en reposo; reduced-motion, sin Lenis y 0 renders en reposo; sin WebGL, pantallas visibles.
  - **Traza de scroll**: 0 reflows forzados; rAF p50 0.27 ms, p95 0.46 ms.
  - **Typecheck, lint y build**:
    - typecheck en verde;
    - lint con los mismos 275 problemas previos (ESLint no cubre los `.ts`);
    - build en verde, sin three en ningún chunk de producción, JS inicial 154.9 KB gzip.
- **Bugs encontrados y corregidos:**
  - El monitor descartaba los cuadros de más de 100 ms como huecos de reposo, así que un equipo a menos de 10 fps nunca bajaba la calidad. Ahora `FrameDriver` marca los cuadros consecutivos (`chained`) y el monitor mide su intervalo real.
  - Cambiar el DPR justo después de dibujar dejaba un cuadro vacío, porque el canvas se borra al cambiar su búfer. El cambio se aplica al principio del cuadro siguiente.
  - El banco de pruebas dejaba `<html data-tier>` al salir y podía aplicar el tier después de desmontarse.
- **Hallazgos:**
  - React Router navega dentro de una transición: si la ruta nueva tarda en estar lista, la landing sigue montada, con sus listeners activos. El cleanup corre recién cuando React la desmonta. Es el comportamiento correcto, pero las pruebas tienen que esperar a que el DOM salga.
  - Ajeno a esta rama: `Pricing.jsx` y `PricingCard.jsx` de la landing actual cargan `grainy-gradients.vercel.app/noise.svg`, que hoy responde 402. Esa sección se reemplaza en M6.
- **Pendientes:**
  - FPS y draw calls en hardware real (procedimiento en [[Landing_Motor3D]]).
  - Alinear [[Protocolo_Agente]] y [[Ramas_Git]] con la regla de recomendar commits sin ejecutarlos.
