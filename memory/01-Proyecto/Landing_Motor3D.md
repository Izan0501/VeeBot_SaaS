---
tipo: proyecto
dominio: frontend
estado: implementado
rama: refactor/m0b-engine-without-r3f
actualizado: 2026-11-29
tags: [veebot, frontend, landing, 3d, rendimiento]
---

# 🧊 Landing con motor 3D

Reimplementación de la landing según el prototipo **"VeeBot Prototipo 3D"** (artifact `QCGeEwVJ4dPPu6qmSRbYkv`, copia de referencia en `docs/prototype-engine3d/`). Las decisiones de arquitectura están en [[ADR_16_Motor_3D_Landing]] y [[ADR_17_Motor_3D_Sin_R3F]].

## Módulos
| # | Rama | Alcance | Estado |
|---|---|---|---|
| M0 | `refactor/m0-engine-foundation` | Motor, calidad por tier, code splitting, sin cambios visibles | Integrado en `dev` (PR #2) |
| M0b | `refactor/m0b-engine-without-r3f` | Motor sin R3F: three imperativo, niveles de material en runtime, monitor de FPS propio | Implementado, pendiente de PR |
| M1 | `refactor/m1-navbar-hero` | Navbar + hero con el iPhone de la ingesta | — |
| M2 | `refactor/m2-data-morph` | Tabla → Excel → CSV en CSS | — |
| M3 | `refactor/m3-metrics-mac` | MacBook *pinned* con las pantallas del dashboard | — |
| M4 | `refactor/m4-comparator` | iPhone del comparador | — |
| M5 | `refactor/m5-digital-twin` | Grid Digital Twin | — |
| M6 | `refactor/m6-pricing-faq` | Pricing + FAQ | — |
| M7 | `refactor/m7-footer-global-polish` | Footer, tema sin FOUC, JSON-LD, limpieza final | — |

## Estructura (`client/src/landing/`)
| Carpeta | Contenido |
|---|---|
| `engine/` | `math`, `quality`, `scrollStore`, `layout`, `FrameDriver`, `stageSlots`, `Stage`, `SceneRoot`, `Engine3D`, `fpsMonitor`, `ProjectedScreen`, `environment`, `webgl`, `debug`, `engine.css` |
| `three/` | Geometría procedural (`shapes`, `phone`, `mac`, `textures`), catálogo de materiales por tier y `assets` (todo se crea una vez por tier) |
| `dev/` | Banco de pruebas del motor, solo en desarrollo: ruta `/__engine` |

Chunks: `engine/` sin three (FrameDriver, layout, stageSlots, quality, debug, webgl) puede ir en el chunk de la landing; `SceneRoot`, `Engine3D`, `fpsMonitor`, `Stage`, `ProjectedScreen`, `environment` y `three/` van en el chunk 3D diferido (147.0 KB gzip con three, medido aislado).

## Contratos del motor
- **Canvas**: uno solo, `position: fixed`, montado **dentro** del `<main>` aislado de `LandingLayout`, con `z-index: 1`.
- **Etapa**: `.st` (caja de la vista) con `.st-dom` (`z-index: 2`, `perspective`) adentro; las pantallas son `.pl.pl-screen.pl-phone|pl-mac` con `data-pl`.
- **Etapa *pinned***: contenedor pinned → primer hijo `.st-sticky` (`z-index: 2`, **sin fondo**) → `.st`. Se registra con `pin` y `sticky`. La etapa puede estar desplazada dentro del sticky (grilla, padding): el desplazamiento se mide con el layout, nunca por cuadro.
- **Fondo**: siempre en la sección, nunca en el sticky: el modelo se ve a través del sticky.
- **Controlador**: `update()` devuelve `true` solo si cambió la pose o el estado; si no, la vista queda limpia y el loop se detiene.
- **Ciclo de vida** (`SceneRoot` → `Engine3D`):
  - Un cambio de `quality` (otro tier) rehace el motor.
  - Controladores y `onContextFail` se leen por referencia: recrearlos en cada render no rehace nada.
- **Montaje de la landing**:
  - Orden: `startDriver` → sonda WebGL → `detectTier` → `applyTier` → `SceneRoot`.
  - Si la ruta se desmontó antes de que `detectTier` resuelva, solo se libera la sonda.
  - Al desmontar: `stopDriver()`, `setNo3d(false)` y `clearTier()`.
- **Navegación**: React Router navega dentro de una transición, así que la landing se desmonta (y su cleanup corre) recién cuando la ruta nueva está lista.

## Niveles de calidad
| | Bajo | Medio | Alto (= prototipo) |
|---|---|---|---|
| Pixel ratio | 1 | 1.5 | 2 |
| Antialias | No | Sí | Sí |
| Materiales | Standard | Physical en vidrio y lentes | Physical completo |
| Entorno | Luces, sin PMREM | PMREM 256 | PMREM 512 |
| Geometría | curve 8 · bevel 2 · teclado en bloque | 16 · 4 | 28 · 8 · teclas individuales |

Prioridad sobre el tier: sin WebGL → `data-no3d`; `prefers-reduced-motion` → poses fijas. En runtime, el monitor de FPS ajusta la calidad con histéresis y nunca toca la geometría:
- **Muestras**: solo cuadros consecutivos que dibujan, en ventanas de 60.
- **Baja** con < 45 fps en 2 ventanas seguidas, en este orden:
  1. DPR, de a 0.5 hasta 1.
  2. Materiales: full → glass → none. Se crean y precompilan al arrancar y se cambian por referencia.
  3. Balanceo y brillo.
- **Sube** en el orden inverso, con > 57 fps en 4 ventanas seguidas.
- Si la calidad oscila 3 veces, deja de subir.

## Paridad con el prototipo (2026-11-29)
Chromium sin GPU (SwiftShader), 1440 × 900, `prefers-reduced-motion`, pantallas ocultas para comparar solo cuerpos e iluminación. Media de gris por región (0–255).

| Región | Prototipo (r158) | Motor nuevo (r187, exposición 1.12) |
|---|---|---|
| Hero: vidrio arriba / medio / abajo | 102 / 85 / 34 | 97 / 82 / 34 |
| Hero: cuerpo | 68 | 68 |
| Comparador: vidrio arriba / medio / abajo / cuerpo | 34 / 33 / 34 / 34 | 34 / 34 / 36 / 35 |
| Mac: tapa medio / abajo | 21 / 34 | 22 / 34 |
| Mac: teclas / aluminio | 38 / 184 | 32 / 183 |

Las cajas de las etapas coinciden al píxel (hero 584 × 774; comparador 460 × 732 en x = 490, y = 72).

**Motor sin R3F (2026-11-29):** las capturas de hero, comparador y Mac en tier alto son idénticas píxel a píxel a las del motor con R3F (diferencia máxima 0), así que la tabla sigue valiendo.

## Herramientas de QA
| Parámetro | Dónde | Qué hace |
|---|---|---|
| `?tier=low\|mid\|high` | Siempre | Fuerza el tier; queda en `<html data-tier>` |
| `?poster=1` | Siempre | Progresos fijos por etapa, para capturas |
| `?debug=1` | Build de producción | Habilita `window.__veebot` (en desarrollo siempre está) |
| `?env=256\|512`, `?exposure=` | Modo debug | Fuerzan PMREM y exposición, para recalibrar la paridad |
| `?noscreen=1` | Solo `/__engine` | Oculta las pantallas para comparar cuerpos |
| `?adapt=0` | Modo debug | Apaga el monitor de FPS: calidad fija del tier, para capturas y para medir FPS sin ajuste |

`window.__veebot`:
- `freeze(t)` y `setProgress(etapa, p)`.
- `loseContext(ms?)`: simula la pérdida del contexto; con `ms`, lo restaura después de ese tiempo.
- `adapt(-1 | 1)`: fuerza un paso del ajuste de calidad.
- `info()`:
  - **Motor**: tier, DPR, búfer, materiales, efectos, FPS, registro del monitor (`adaptLog`), renders.
  - **GPU**: draw calls, triángulos, programas, geometrías, texturas.
  - **Vistas**: rectángulos en píxeles de dispositivo y etapas.
  - **Fugas**, consultable aun sin motor montado: motores vivos, canvases, driver, observers y lo que quedó en GPU al último desmontaje (`lastDispose`). Ahí puede quedar 1 textura: la LUT DFG de three, que se libera con el contexto.

## Medición en hardware real
Las cifras de FPS y draw calls del 3D salen de hardware real, no de Chromium sin GPU.
1. Mac: `npm run dev -- --host` y abrir `http://localhost:5173/__engine?tier=high`.
2. iPhone (misma red Wi-Fi): abrir `http://<IP-de-la-Mac>:5173/__engine`. El tier se detecta solo; forzarlo con `?tier=`.
3. Recorrer la página entera con scroll y leer el HUD (abajo a la izquierda): `fps`, `calls`, `triangles`, `programs`, `canvases`, y `dpr`, `materials` y `adaptLog` para ver si el monitor bajó la calidad. Para medir los FPS sin ajuste automático, agregar `?adapt=0`; en un build de producción, también `?debug=1`.
4. Rendimiento en Chrome (Mac): DevTools → Performance → CPU 4× → grabar un scroll completo. Buscar avisos "Forced reflow" y la duración de los cuadros.
5. Safari (iPhone): Mac → Safari → Desarrollo → [iPhone] → Línea de tiempo, grabar el scroll.

## Relacionado
[[ADR_16_Motor_3D_Landing]] · [[ADR_17_Motor_3D_Sin_R3F]] · [[Frontend_Paginas]] · [[Ramas_Git]] · [[Bitacora_refactor-m0-engine-foundation]] · [[Bitacora_refactor-m0b-engine-without-r3f]]
