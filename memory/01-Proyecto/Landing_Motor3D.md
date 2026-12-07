---
tipo: proyecto
dominio: frontend
estado: implementado
rama: refactor/m3-metrics-mac3d
actualizado: 2026-12-03
tags: [veebot, frontend, landing, 3d, rendimiento]
---

# 🧊 Landing con motor 3D

Reimplementación de la landing según el prototipo **"VeeBot Prototipo 3D"** (artifact `QCGeEwVJ4dPPu6qmSRbYkv`, copia de referencia en `docs/prototype-engine3d/`). Las decisiones de arquitectura están en [[ADR_16_Motor_3D_Landing]] y [[ADR_17_Motor_3D_Sin_R3F]].

## Módulos
| # | Rama | Alcance | Estado |
|---|---|---|---|
| M0 | `refactor/m0-engine-foundation` | Motor, calidad por tier, code splitting, sin cambios visibles | Integrado en `dev` (PR #2) |
| M0b | `refactor/m0b-engine-without-r3f` | Motor sin R3F: three imperativo, niveles de material en runtime, monitor de FPS propio | Integrado en `dev` (PR #3) |
| M1 | `refactor/m1-navbar-hero` | Navbar + hero con el iPhone de la ingesta | Integrado en `dev` (PR #4) |
| M2 | `refactor/m2-data-morph` | Tabla → Excel → CSV en CSS | Integrado en `dev` (PR #5) |
| M3 | `refactor/m3-metrics-mac3d` | MacBook *pinned* con las pantallas del dashboard | Implementado, pendiente de PR |
| M4 | `refactor/m4-comparator` | iPhone del comparador | — |
| M5 | `refactor/m5-digital-twin` | Grid Digital Twin | — |
| M6 | `refactor/m6-pricing-faq` | Pricing + FAQ | — |
| M7 | `refactor/m7-footer-global-polish` | Footer, tema sin FOUC, JSON-LD, limpieza final | — |

## M1 · Navbar y hero
- **Componentes**:
  - `sections/LandingNav.tsx` y `sections/Hero.tsx` reemplazan a `components/common/Navbar.jsx` y `components/landing/HeroSection.jsx`, que solo usaba la landing.
  - La pantalla del iPhone es `screens/DashMock.tsx` en variante teléfono, con las pantallas Importar y Candidatos. M3 la extiende con el sidebar nuevo y las demás pantallas para la Mac.
- **Estilos**: `styles/{tokens,landing,dash}.css`, todo bajo `.vb`. El tema oscuro sale de `html.dark .vb`, la clase que ya pone `ThemeContext`.
- **Fuente**: Archivo variable con eje `wdth`, solo dentro de `.vb`.
  - Se precarga solo el archivo latino del hero y solo en `/`: un plugin de Vite inyecta un script inline con la URL con hash.
  - Una fuente de respaldo con métricas ajustadas evita el salto de layout (CLS) cuando carga Archivo.
- **Motor en producción**: `LandingRuntime` arranca el driver, detecta el tier y carga el chunk 3D diferido. `StageSlot` es el componente de etapa que comparten el banco de pruebas y la landing.
- **Navbar sin animar layout**:
  - El estado compacto se anima con transform, opacity y clip-path. El indicador del link activo usa clip-path en vez de animar `left` y `width`.
  - `backdrop-filter` solo en tiers medio y alto; en el bajo, superficie opaca.
- **Controlador del hero**: porta `initHero` y la línea de tiempo de la ingesta del prototipo.
  - Las posiciones dentro del teléfono (`offsetTop` de la cola, del botón y alto del contenido) se miden al montar, cuando cargan las fuentes y al cambiar de idioma; nunca dentro del loop.
- **i18n**: claves `landing.nav.*`, `landing.hero.*` y `landing.phone.*`. Las claves en inglés quedan pendientes de revisión. Se borran las claves `navbar.*` que ya no usa nadie. `i18n.js` mantiene `<html lang>` al día.
- **Línea de tiempo de la ingesta** (`ingest/timeline.ts`): eventos discretos con temporizadores; el scroll interno y la barra son transiciones CSS (`transform`). Corre también sin WebGL, se pausa fuera de pantalla y se congela con reduced-motion, `?poster=1` o `__veebot.freeze(t)`. El motor 3D solo anima por cuadro mientras vuelan las hojas de CV.
- **Carga diferida** (ajustes tras medir):
  - El arranque del motor (sonda WebGL, tier, chunk 3D) corre después de `load`, en un momento ocioso. La primera creación de un contexto WebGL es síncrona y cara: con SwiftShader y CPU 4× tardó 1.45 s dentro del render inicial.
  - `LandingRuntime`, Lenis (6 KB gzip) y la pantalla del teléfono (`DashMock`, con su CSS) van en chunks aparte. `engine.css` queda en el inicial (lo importa `StageSlot`): oculta los planos `.pl` hasta que el motor los proyecta.
  - La escena se construye en tareas separadas (entorno → modelos → etapas).
  - `--vh` se fija al evaluar `scrollStore`, antes del primer render.
- **Fuente de respaldo**: un `@font-face` «Archivo Fallback» por rango de peso, más uno para el título condensado al 94 %, con `size-adjust` medido contra Arial. Sin precarga, el CLS por el cambio de fuente bajó de 0.0029 a 0.0002.

### Verificación de M1 (2026-11-29)
Chromium sin GPU (SwiftShader); carga con 3 corridas y mediana, CPU 4×, móvil con 4G lenta.

| Métrica | `dev` (base) | M1 |
|---|---|---|
| JS inicial (gzip) | 154.9 KB | 158.5 KB |
| LCP desktop / móvil | 1368 / 2368 ms | 620 / 1896 ms |
| CLS desktop / móvil | 0 / 0 | 0 / 0 |
| TBT desktop / móvil (suma de tareas largas de toda la corrida) | 44 / 40 ms | 166 / 148 ms |
| Scroll desktop | 25 fps | 60 fps |

- El TBT extra es el arranque 3D diferido (sonda WebGL y primer cuadro con SwiftShader); hay que medirlo en hardware real.
- **Paridad**: capturas del prototipo y de M1 congeladas en t = 2, 4.6, 7 y 13 s a 1440, 1024, 768 y 390, en claro y oscuro: iguales salvo detalles de la fuente. Dentro del teléfono, el prototipo usa «Archivo» de su runtime y M1 «Archivo Variable» de fontsource; la tarjeta de Match mide 14 px más en el prototipo y el desfase visible es de 3 px en t = 13.
- **Tiers**: bajo, 0 renders en reposo (la ingesta corre con temporizadores, sin cuadros); reduced-motion, sin Lenis y 0 renders; sin WebGL, teléfono plano con la ingesta animada y sin hojas.
- **Ciclo de vida**: `/` → `/login`: 0 motores, observers apagados, `data-tier` borrado y listeners de `window` de 21 a 4; al volver, 1 motor sin errores.
- **Reflows forzados durante el scroll**: 0 en `/__engine` y 386 en la landing (27 en la base).
  - Lenis llama a `scrollTo` en cada cuadro, y las secciones viejas (framer-motion `renderSVG`/`renderHTML` y animaciones CSS) dejan el layout sucio justo antes.
  - Desaparece a medida que M2–M6 reemplacen esas secciones.
- **Pendientes de decisión**: la precarga de la fuente (90 KB) le suma ~440 ms al LCP móvil cuando el bundle compite por ancho de banda. Con la carga diferida, M1 queda en 1.90 s con la precarga.
- **Claves en inglés pendientes de revisión**: todas las de `landing.*` en `en.json`.

## M2 · Data Intelligence (tabla → Excel → CSV)
- **Componente**: `sections/DataSection.tsx` reemplaza a `components/landing/DataIntelligence.jsx`, que se borró. Estilos en `styles/data.css` y filas de muestra en `screens/sampleData.ts`.
- **Animación solo con CSS**, como el prototipo: `--p` (tabla → hoja) y `--q` (hoja → archivo) mueven todo.
  - Las calcula `engine/usePinProgress`: progreso del tramo desde el layout cacheado, suavizado en la fase `write` del driver, y escrito solo cuando cambia.
  - Con `?poster=1` queda en 0.46. En reposo, el tramo no pide cuadros.
- **Auditoría** (`clip-path` animado de `.mp-card`): con CPU 4× el cuadro cuesta ~4.6 ms (estilo 1.7, layout 0.2, pintura 0.7, capas 0.55, rAF 1.4). Se mantiene como en el prototipo.
- **Verificación (2026-11-29)**:
  - Paridad con el prototipo en 5 puntos del tramo (0, 0.3, 0.46, 0.75 y 1) a 1440, en oscuro y a 390.
  - JS inicial: 159.3 KB gzip.
  - LCP desktop / móvil: 380 / 1944 ms. CLS: 0.
  - Las escrituras de la sección no fuerzan layout. Los reflows forzados del scroll siguen siendo los de M1 (Lenis × secciones viejas).
- **Claves en inglés pendientes de revisión**: `landing.data.*`.

## M3 · Métricas (MacBook con el dashboard)
- **Componentes**:
  - `sections/MetricsSection.tsx` reemplaza a `components/landing/AnalyticsSection.jsx`, que se borró.
  - La Mac es una etapa *pinned* de 5.3 pantallas: el recorrido del prototipo (3.4 de scroll) y el cierre (0.9). El bento usa la aparición `.rv` (`engine/useReveal`).
- **Cierre (fuera del prototipo, pedido 2026-12-02)**: terminado el Comparador, la tapa baja y la cámara vuelve a la pose inicial; recién entonces la sección sigue de largo. Todo depende del progreso, así que al volver desde abajo la Mac se reabre mostrando el Comparador. Las duraciones están en `screens/macMetrics.ts` (`MAC_TRAVEL`).
- **Dashboard de la Mac** (`screens/DashMac.tsx`, chunk diferido, decisión 7: sidebar nuevo del prototipo):
  - Pantallas Candidatos (tabla), Analíticas, Digital Twin y Comparador.
  - Los datos se calculan como en el prototipo (`screens/dashData.ts`).
  - Encabezados y controles son clases, no elementos reales, porque es una ilustración.
- **Controlador** (`controllers/mac.ts`): tapa, cámara, apagado y brillo de la pantalla (`.mac-off`, `.pl-glare`) y píldoras de pasos. Lo que se ve dentro de la pantalla lo escribe `controllers/macScreen.ts`.
  - Los desplazamientos máximos los mide DashMac al montar, con las fuentes y al cambiar de idioma (`screens/macMetrics.ts`).
  - El loop no mide ni busca en el DOM.
- **Guion de la pantalla** (`controllers/macScreen.ts`, fuera del prototipo, pedido 2026-12-02): todo sale del progreso del scroll, así que va igual hacia atrás.
  - Cada pantalla es una capa ya maquetada; la siguiente sube y cubre a la anterior (sin cambios de `display` a mitad del scroll).
  - El desplazamiento es casi lineal, sin tramos muertos.
  - Digital Twin no desborda: la conversación aparece mensaje a mensaje y las respuestas se escriben palabra por palabra. El hilo va anclado abajo, como un chat: cada mensaje empuja a los anteriores.
  - Comparador: tarjetas y veredicto entran mientras se desplaza.
  - Solo se escriben `transform`, `translate`, `opacity` y `visibility`. Con movimiento reducido no hay deslizamientos ni apariciones graduales.
- **i18n**: solo el español va en el bundle; el inglés se carga cuando es el idioma activo (`i18n.js`, backend mínimo). Libera 2.7 KB gzip del JS inicial. El idioma de respaldo pasa a español.
- **Verificación (2026-11-29)**:
  - Paridad con el prototipo en 6 puntos del tramo (0.1, 0.3, 0.4, 0.55, 0.73 y 0.9), en oscuro y a 390.
  - El desplazamiento interno difiere hasta ~15 px por la diferencia de fuente ya registrada en M1.
  - Mac: 11 draw calls, 0 renders en reposo (tiers bajo y alto).
  - Costo por cuadro con CPU 4×: ~4.4 ms. Las escrituras del controlador no fuerzan layout.
  - Sin WebGL: dashboard plano y tramo de una pantalla.
  - Al cambiar de ruta con la Mac montada: GPU en 0 (más la LUT de three).
  - JS inicial: 159.6 KB gzip. LCP desktop / móvil: 396 / 1920 ms. CLS: 0.
- **Bug encontrado**: en M1 solo se habían portado las reglas que muestran Importar y Candidatos; las otras pantallas salían en blanco.
- **Bug encontrado (2026-12-02)**: una vista que solo cambiaba de posición no se redibujaba; al entrar o salir del tramo la pantalla DOM se separaba del cuerpo. Corregido en `engine/Stage.ts`. Toda etapa se verifica también entrando y saliendo del tramo.
- **Escrituras por cuadro**: una variable CSS va en el elemento que la usa, no en la pantalla (si no, se recalcula todo el dashboard).
- **Cierre de M3 (2026-12-03, GPU M4)**: LCP móvil 1996 ms de mediana (2060 / 1992 / 1996, presupuesto < 2000) y escritorio 680 ms, con CPU 4× y en móvil red de 1.6 Mbps y 150 ms. CLS 0 en la carga y en un recorrido completo. No es comparable con las cifras anteriores, que eran sin GPU. Banco `/__engine` y cambio de ruta correctos.
- **Claves en inglés pendientes de revisión**: `landing.mac.*`.

## Estructura (`client/src/landing/`)
| Carpeta | Contenido |
|---|---|
| `engine/` | `math`, `quality`, `scrollStore`, `layout`, `FrameDriver`, `stageSlots`, `Stage`, `SceneRoot`, `Engine3D`, `fpsMonitor`, `ProjectedScreen`, `environment`, `webgl`, `debug`, `engine.css` |
| `three/` | Geometría procedural (`shapes`, `phone`, `mac`, `textures`), catálogo de materiales por tier y `assets` (todo se crea una vez por tier) |
| `dev/` | Banco de pruebas del motor, solo en desarrollo: ruta `/__engine` |
| `sections/` | Secciones de la landing: `LandingNav`, `Hero`, `DataSection`, `MetricsSection`; `Deferred` (suspende lo que está fuera de pantalla) |
| `screens/` | Pantallas DOM que viven dentro de los dispositivos: `DashMock` (teléfono), `DashMac` (Mac, con `macMetrics` como contrato con el controlador) y datos de muestra |
| `ingest/` | Línea de tiempo de la ingesta del hero |
| `controllers/` | Controladores 3D de producción: `hero`, `mac` y el guion de su pantalla (`macScreen`) |
| `styles/` | `tokens`, `landing` y `dash`, todo bajo `.vb` |

Chunks: `engine/` sin three (FrameDriver, layout, stageSlots, quality, debug, webgl) puede ir en el chunk de la landing; `SceneRoot`, `Engine3D`, `fpsMonitor`, `Stage`, `ProjectedScreen`, `environment` y `three/` van en el chunk 3D diferido (147.0 KB gzip con three, medido aislado).

## Contratos del motor
- **Canvas**: uno solo, `position: fixed`, montado **dentro** del `<main>` aislado de `LandingLayout`, con `z-index: 1`.
- **Etapa**: `.st` (caja de la vista) con `.st-dom` (`z-index: 2`, `perspective`) adentro; las pantallas son `.pl.pl-screen.pl-phone|pl-mac` con `data-pl`.
- **Etapa *pinned***: contenedor pinned → primer hijo `.st-sticky` (`z-index: 2`, **sin fondo**) → `.st`. Se registra con `pin` y `sticky`. La etapa puede estar desplazada dentro del sticky (grilla, padding): el desplazamiento se mide con el layout, nunca por cuadro.
- **Fondo**: siempre en la sección, nunca en el sticky: el modelo se ve a través del sticky.
- **Redibujo**: una vista se redibuja si cambia su posición o tamaño, su progreso o lo que diga el controlador. El canvas es fijo: si la página se mueve y no se redibuja, el modelo queda atrás de sus pantallas DOM.
- **Primer cuadro de una etapa *pinned***: toma el progreso real, sin suavizado desde 0.
- **Nodos que un controlador guarda**: su `key` de React no puede depender del texto traducido.
- **Dentro de una pantalla `.pl`, nunca `visibility: visible`**: usar `inherit`. Un hijo `visible` se pinta aunque la pantalla esté oculta, plano y a tamaño completo.
- **Render 3D solo si cambia la pose**: el progreso por sí solo no ensucia la vista. Mientras la pose está quieta, la sección anima DOM y el canvas conserva su cuadro.
- **Bloques fuera de pantalla**: lo no migrado y el footer van en `Deferred` (`content-visibility`); sus animaciones infinitas costaban en toda la página. Se puede quitar cuando M4-M7 reemplacen esas secciones.
- **Verificación de una etapa *pinned***: barrer desde antes de la llegada (tapa o modelo en su pose inicial), no solo el interior del tramo.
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
- `freeze(t)` (también congela la línea de tiempo de la ingesta) y `setProgress(etapa, p)`.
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
[[ADR_16_Motor_3D_Landing]] · [[ADR_17_Motor_3D_Sin_R3F]] · [[Frontend_Paginas]] · [[Ramas_Git]] · [[Bitacora_refactor-m0-engine-foundation]] · [[Bitacora_refactor-m0b-engine-without-r3f]] · [[Bitacora_refactor-m1-navbar-hero]]
