---
tipo: proyecto
dominio: frontend
estado: implementado
rama: refactor/m0-engine-foundation
actualizado: 2026-11-29
tags: [veebot, frontend, landing, 3d, rendimiento]
---

# 🧊 Landing con motor 3D

Reimplementación de la landing según el prototipo **"VeeBot Prototipo 3D"** (artifact `QCGeEwVJ4dPPu6qmSRbYkv`, copia de referencia en `docs/prototype-engine3d/`). Las decisiones de arquitectura están en [[ADR_16_Motor_3D_Landing]].

## Módulos
| # | Rama | Alcance | Estado |
|---|---|---|---|
| M0 | `refactor/m0-engine-foundation` | Motor, calidad por tier, code splitting, sin cambios visibles | Implementado, pendiente de PR |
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
| `engine/` | `math`, `quality`, `scrollStore`, `layout`, `FrameDriver`, `stageSlots`, `Stage`, `SceneRoot`, `ProjectedScreen`, `environment`, `webgl`, `debug`, `engine.css` |
| `three/` | Geometría procedural (`shapes`, `phone`, `mac`, `textures`), catálogo de materiales por tier y `assets` (todo se crea una vez por tier) |
| `dev/` | Banco de pruebas del motor, solo en desarrollo: ruta `/__engine` |

Chunks: `engine/` sin three (FrameDriver, layout, stageSlots, quality, debug, webgl) puede ir en el chunk de la landing; `SceneRoot`, `Stage`, `ProjectedScreen`, `environment` y `three/` van en el chunk 3D diferido.

## Contratos del motor
- **Canvas**: uno solo, `position: fixed`, montado **dentro** del `<main>` aislado de `LandingLayout`, con `z-index: 1`.
- **Etapa**: `.st` (caja de la vista) con `.st-dom` (`z-index: 2`, `perspective`) adentro; las pantallas son `.pl.pl-screen.pl-phone|pl-mac` con `data-pl`.
- **Etapa *pinned***: contenedor pinned → primer hijo `.st-sticky` (`z-index: 2`, **sin fondo**) → `.st`. Se registra con `pin` y `sticky`. La etapa puede estar desplazada dentro del sticky (grilla, padding): el desplazamiento se mide con el layout, nunca por cuadro.
- **Fondo**: siempre en la sección, nunca en el sticky: el modelo se ve a través del sticky.
- **Controlador**: `update()` devuelve `true` solo si cambió la pose o el estado; si no, la vista queda limpia y el loop se detiene.

## Niveles de calidad
| | Bajo | Medio | Alto (= prototipo) |
|---|---|---|---|
| Pixel ratio | 1 | 1.5 | 2 |
| Antialias | No | Sí | Sí |
| Materiales | Standard | Physical en vidrio y lentes | Physical completo |
| Entorno | Luces, sin PMREM | PMREM 256 | PMREM 512 |
| Geometría | curve 8 · bevel 2 · teclado en bloque | 16 · 4 | 28 · 8 · teclas individuales |

Prioridad sobre el tier: sin WebGL → `data-no3d`; `prefers-reduced-motion` → poses fijas. En runtime, si los FPS caen de forma sostenida, el monitor baja el DPR y después apaga balanceo y brillo (con histéresis); nunca toca la geometría.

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

## Herramientas de QA
| Parámetro | Dónde | Qué hace |
|---|---|---|
| `?tier=low\|mid\|high` | Siempre | Fuerza el tier; queda en `<html data-tier>` |
| `?poster=1` | Siempre | Progresos fijos por etapa, para capturas |
| `?debug=1` | Build de producción | Habilita `window.__veebot` (en desarrollo siempre está) |
| `?env=256\|512`, `?exposure=` | Modo debug | Fuerzan PMREM y exposición, para recalibrar la paridad |
| `?noscreen=1` | Solo `/__engine` | Oculta las pantallas para comparar cuerpos |

`window.__veebot`: `freeze(t)`, `setProgress(etapa, p)`, `info()` (tier, DPR, FPS, renders, canvases, draw calls, triángulos, programas, geometrías, texturas, etapas).

## Medición en hardware real
Las cifras de FPS y draw calls del 3D salen de hardware real, no de Chromium sin GPU.
1. Mac: `npm run dev -- --host` y abrir `http://localhost:5173/__engine?tier=high`.
2. iPhone (misma red Wi-Fi): abrir `http://<IP-de-la-Mac>:5173/__engine`. El tier se detecta solo; forzarlo con `?tier=`.
3. Recorrer la página entera con scroll y leer el HUD (abajo a la izquierda): `fps`, `calls`, `triangles`, `programs`, `canvases`.
4. Rendimiento en Chrome (Mac): DevTools → Performance → CPU 4× → grabar un scroll completo. Buscar avisos "Forced reflow" y la duración de los cuadros.
5. Safari (iPhone): Mac → Safari → Desarrollo → [iPhone] → Línea de tiempo, grabar el scroll.

## Relacionado
[[ADR_16_Motor_3D_Landing]] · [[Frontend_Paginas]] · [[Ramas_Git]] · [[Bitacora_refactor-m0-engine-foundation]]
