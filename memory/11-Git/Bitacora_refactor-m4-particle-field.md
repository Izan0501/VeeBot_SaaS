---
tipo: bitacora
dominio: git
estado: vigente
rama: refactor/m4-particle-field
actualizado: 2026-12-07
tags: [veebot, bitacora, frontend, landing, particulas, rendimiento]
---

# Bitácora — rama `refactor/m4-particle-field`

## 2026-12-07
- **Pedido:** M3 ya está integrado en `dev`. M4 aplica el fondo de partículas aprobado del prototipo a lo migrado hasta M3 (hero, Data, Métricas), **sin reubicar secciones** (eso va al final, en M8). Los módulos siguientes suman cada uno su forma del fondo y sus animaciones, con la misma exigencia de rendimiento por dispositivo. El plan M4–M7 pasa a M4–M8 ([[Landing_Motor3D]]).
- **Qué se hizo** ([[ADR_18_Campo_Particulas_Fondo]]):
  - Un canvas 2D fijo con `z-index: -1` dentro del `<main>` aislado, detrás de las secciones, que ahora son translúcidas **solo mientras el campo está vivo** (`html[data-field]`).
  - Formas `chaos` (hero), `table` (Data) y `orbit` (Métricas). Cada sección va en `<FieldZone state="…">`; el campo ordena las zonas por su posición medida.
  - Calidad por tier, regulador propio de costo, reposo a 30 → 15 cuadros por segundo, 0 cuadros en reposo en tier bajo y con movimiento reducido, recorte al `<main>`.
  - La carpeta `docs/prototype-engine3d/` se actualizó con el diseño v18 (la copia de M0 estaba desactualizada).
- **Archivos:**
  - Nuevos en `client/src/landing/field/`: `FieldZone.tsx`, `zones.ts`, `FieldLayer.tsx`, `FieldEngine.ts`, `states.ts`, `config.ts`, `field.css`.
  - Modificados en `client/src/landing/`: `LandingRuntime.tsx`, `engine/{FrameDriver,scrollStore,layout,quality,debug}.ts` (puntero en píxeles, versión del layout, tier sin WebGL, sección de QA) y comentarios en `Scene3D.tsx` y `dev/labControllers.ts`. En `client/src/pages/`: `LandingPage.jsx`.
  - `docs/prototype-engine3d/`: `Main.dc.html` (v18), `particles.js`, `escenas.js`, `escenas.css`, `fondo.css` y `README.md`.
  - Bóveda: [[ADR_18_Campo_Particulas_Fondo]], [[Landing_Motor3D]], [[Frontend_Paginas]], [[Ramas_Git]] y [[MOC_VeeBot]].
- **Verificación** (Chrome real con GPU, `chrome-headless-shell` + ANGLE Metal, DPR 2; recorrido completo de la página con rueda):

| Prueba | Resultado |
|---|---|
| Tier alto, CPU 1× / 4× | 60 fps, p95 16.7 / 16.8 ms, máx 33 ms; costo del campo 0.8–1.2 / 1.9 ms de un presupuesto de 4 |
| Tier medio, CPU 4× | 60 fps, p95 16.7 ms; campo 1.35 ms (2600 partículas) |
| Tier bajo, CPU 4× | 60 fps; **0 cuadros del campo en reposo** (1000 partículas) |
| Móvil 390×844 a DPR 3, tier medio, CPU 4× | 60 fps; campo 0.74 ms (1200 partículas) |
| Estrés CPU 12× (tier alto) | el regulador baja a 47 % de las partículas y el monitor 3D a DPR 1.5; 48 fps medios, p95 33 ms |
| Reposo, tier alto y medio | campo a 30 cuadros por segundo (15 tras 10 s) |
| Movimiento reducido | modo quieto; 0 cuadros en reposo y se redibuja al hacer scroll |
| JS inicial | 159.72 → **159.98 KB** gzip (+0.26; presupuesto 160); chunk del campo 4.40 KB + 0.25 KB de CSS |
| LCP desktop (CPU 4×, mediana de 5) | 352 → 328 ms; CLS 0 en carga y en recorrido |
| LCP móvil (CPU 4×, 1.6 Mbps, 150 ms; mediana de 5) | 2004 → 2000 ms; CLS 0 |
| Paridad con `?field=0` contra la base | 0 píxeles distintos en 3 puntos del recorrido (1440×900) |
| `?poster=1` | capturas idénticas entre corridas (hash) |
| Recorte al `<main>` | 0 píxeles del campo por debajo de su borde inferior, con zonas hasta el final |
| Ida y vuelta a `/login` | 0 canvas, 0 tareas y 0 elementos medidos al irse; 1 canvas al volver |
| Sin WebGL (`--disable-3d-apis`) | el campo se dibuja (tier heurístico); dashboard plano como antes |
| StrictMode (dev), resize 1440 → 390 → 1440, cambio de tema en caliente | sin errores; partículas 4200 / 1700 según el ancho |
| Memoria | basura en scroll 12.7 → 1.4 MB/s; heap tras GC +0.6 MB en 20 s de scroll |
| Typecheck, build | en verde; lint en 258 (los mismos de antes: los `.ts/.tsx` no se lintean) |

- **Bug encontrado y corregido:** las formas escribían su posición en un objeto `{x, y}` y recibían dobles por argumento: V8 asigna un objeto por cada escritura y cada argumento no inlineado, ~12 MB/s de basura que se vio con el muestreo de asignaciones del heap (`HeapProfiler.startSampling` con `includeObjectsCollectedByMinorGC`). Ahora reciben arreglos e índice y escriben en un `Float64Array`. El resultado dibujado es idéntico (mismo hash en `?poster=1`).
- **Hallazgos para los módulos siguientes:**
  - El margen del JS inicial quedó en **0.02 KB** con el campo y en **0.19 KB** tras reemplazar el bento por «Así puntúa» (diferido): no entra casi nada más al chunk inicial hasta que salgan las secciones viejas. framer-motion (~98 KB gzip) está en el inicial por esas secciones y por `ScrollToTopBtn`; se libera a medida que M5–M8 las reemplazan. Las formas pesadas del fondo (cabeza, robot) van en chunks propios.
  - Con el campo vivo en tier medio y alto el loop de `FrameDriver` ya no se detiene (deriva ambiente); en reposo cuesta un cuadro cada 33 ms.
  - La consola muestra un 402 de `grainy-gradients.vercel.app/noise.svg`: viene de las secciones viejas y también está en la base. Desaparece con el footer nuevo (M8).
  - Si algún dispositivo real no llega a 60 fps con 2D, la palanca siguiente es dibujar con sprites precalculados (`drawImage`) o pasar a puntos WebGL; no hizo falta en las mediciones de hoy.
- **No verificado:**
  - Teléfonos y GPUs reales (solo Chrome en Mac con CPU limitada por software), Safari y Firefox.
  - El tier medio con mezcla aditiva (no la usa).
  - Revisión de las 4 formas de los módulos siguientes (versus, cabeza, V y robot).
- **Pendientes:**
  - ~~«Así puntúa» reemplaza al bento bajo la Mac: va en M7~~ → se hizo en M4 (entrada siguiente).
  - Confirmar que `dev` local tiene el merge de M3 (`git pull`): al empezar, `dev` local seguía en `992d293` (M2) aunque se informó M3 integrado.
  - Texto del hero ("puntuados, comparables y con los que puedes conversar") y largo del pin del Twin (3.9 pantallas): decisiones del producto, sin aplicar.

## 2026-12-07 · «Así puntúa» bajo la Mac
- **Pedido:** la explicación de cómo se calcula el puntaje (debajo de la Mac) también es parte de M4: reemplaza al bento de cifras de M3.
- **Qué se hizo** ([[Landing_Motor3D]] → M4 → Así puntúa):
  - `sections/ScoreBlock.tsx` + `styles/score.css` + `i18n/score.es.json`: barra de niveles con los seis candidatos de ejemplo, umbral ajustable, descarte automático y penalizaciones.
  - `MetricsSection.tsx` carga el bloque en un chunk diferido tras `load` (nuevo `engine/idle.ts`, antes `afterLoadIdle` vivía dentro de `useEngineBoot`); se borraron el bento y su CSS y las claves `landing.mac.bento.*` (es y en); el subtítulo de Métricas pasa a "Candidatos, analíticas, gemelos digitales y comparaciones en un mismo panel".
  - Textos en español dentro del chunk; en inglés, `landing.score` en `en.json`.
- **Respaldo de cada afirmación** (verificado contra el código, no contra el prototipo): rúbrica y penalizaciones en el prompt `cv_scoring` de `20260914121400_reference_data.sql`; bandas en `server/domain/scoring.py` (`fit_tier`); descarte apagado y banda de 20 en `tenant_settings`. Dos ajustes de redacción al portar: "veinte **o más** tecnologías" (la rúbrica penaliza 20+) y umbral inicial **75** en vez de 70, para que Ana (72) quede en "medio" como en la tabla de Data y el dashboard (el default del tenant es 70).
- **Archivos:**
  - Nuevos en `client/src/landing/`: `sections/ScoreBlock.tsx`, `styles/score.css`, `i18n/score.es.json`, `engine/idle.ts`.
  - Modificados: `sections/MetricsSection.tsx`, `styles/metrics.css`, `engine/useEngineBoot.ts` y `client/src/locales/{es,en}.json`.
- **Verificación** (Chrome real, mismo banco):

| Prueba | Resultado |
|---|---|
| JS inicial | **159.81 KB** gzip (antes de «Así puntúa» 159.98; presupuesto 160). El bloque va aparte: 1.9 KB JS + 1.3 KB CSS |
| LCP desktop / móvil (CPU 4×, mediana de 5) | 312 ms / 1988 ms (base de M3 medida hoy: 352 / 2004) |
| CLS | 0 en carga y en recorrido; hueco vs bloque ya cargado: ≤ 7 px a 390, 640, 768, 900, 1024, 1100, 1280, 1440 y 1920 |
| Interacción | el umbral mueve la línea (transform) y recalcula las bandas de los seis candidatos; con el descarte activo, "bajo" pasa a "Descartado" |
| Chunk bloqueado (red cortada) | la landing sigue viva, sin el bloque |
| 390, 768, 1440; claro y oscuro; inglés | sin desbordes ni errores en consola |
| Accesibilidad básica | slider y casilla con `label`, decoración con `aria-hidden`, un `h2` y dos `h3` |
| Campo, 60 fps con CPU 4×, reposo, route, clip, movimiento reducido | sin cambios (campo 1.9 ms) |
| Paridad `?field=0` vs M3 | ≤ 12 píxeles de 1.3 M distintos en los 3 puntos (el bento ya no se compara: está debajo) |
| Typecheck, build; lint | en verde; 258 (sin cambios) |

- **Bugs encontrados y corregidos:**
  - Importar `afterLoadIdle` desde `useEngineBoot` arrastraba todo el módulo del motor (tier, WebGL, debug) al chunk inicial: +1.06 KB y el presupuesto roto. Pasó a `engine/idle.ts`, sin dependencias.
  - Un `lazy()` que falla sin captura desmontaba toda la landing (probado bloqueando el chunk). El bloque lleva `.catch`.
  - "máx. 10" se partía en dos renglones con el ancho del prototipo: ahora `nowrap` a 28 px.
- **Pendiente observado (no de M4):** `DashMac` y `DashMock` también son `lazy` sin guarda; si su chunk falla, el mismo desmontaje. Una línea cada uno; queda para el módulo que los toque.
- **A decidir (producto):** la bajada dice "Gemini audita cada CV técnico"; Gemini puntúa por defecto y Groq lo hace si Gemini está saturado (misma rúbrica, [[ADR_15_Proveedor_IA_Multi]]). El FAQ lo aclara; si se quiere exactitud total en esta sección, se cambia el texto.
