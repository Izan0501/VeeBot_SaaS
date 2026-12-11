---
tipo: proyecto
dominio: frontend
estado: implementado
rama: chore/vercel-config
actualizado: 2026-12-11
tags: [veebot, frontend, landing, 3d, particulas, rendimiento]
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
| M3 | `refactor/m3-metrics-mac3d` | MacBook *pinned* con las pantallas del dashboard | Integrado en `dev` |
| M4 | `refactor/m4-particle-field` | Fondo de partículas (un canvas 2D) en hero, Data y Métricas; infraestructura de formas por sección; **"Así puntúa"** bajo la Mac en lugar del bento | Integrado en `dev` (PR #7) |
| M5 | `refactor/m5-comparator` | iPhone del comparador (etapa fija) + forma *versus* del fondo | Integrado en `dev` |
| M6 | `refactor/m6-digital-twin` | Digital Twin: escena fija con la cabeza de partículas, CV y entrevista + forma *cabeza* del fondo | Integrado en `dev` (PR #10) |
| M7 | `refactor/m7-pricing-faq-mission` | Misión (forma *V*), Pricing y FAQ (forma *calma*) | Integrado en `dev` (merge `41b250f`) |
| M8 | `refactor/m8-footer-global-polish` | Footer con el robot de partículas, **reorden final de secciones**, botones flotantes, tema sin FOUC, JSON-LD, limpieza final | Integrado en `dev` (commit `2aa7d7e`) |
| M9 | `refactor/m9-navbar-island` | Navbar en tres modos (completo, compacto, escondido); esconder y mostrar con la animación de la **Dynamic Island** | Integrado en `dev` (commit `44edc9a`) |
| M10 | `refactor/m10-navbar-twin-section-tags` | Links de las puntas de la isla (opacos 0.7 hasta el final); cuello, hombros y barbilla del modelo de la cabeza del Twin; **carteles de sección** propios en las siete secciones | Integrado en `dev` (commit `a146360`, merge `3ecfa9a`) |

> [!note] 🔁 Refinamiento (2026-12-07): el plan M4–M7 cambió
> El diseño del prototipo se aprobó con un fondo de partículas y una escena nueva de Digital Twin. Por pedido del producto, M4 pasó a ser el fondo (sobre lo ya migrado), y el comparador, el Twin y el resto se corren un módulo. **Las secciones no se reubican hasta M8**, cuando todas están migradas: hasta entonces la landing mantiene el orden de M3 (Hero → Data → Métricas → Comparador → Digital Twin → Pricing → FAQ).

## Diseño aprobado (prototipo v18, 2026-12-07)
- **Orden final** (se aplica en M8): Hero → **Digital Twin** → Métricas (Mac) → Comparador → Data (Excel) → Misión → Precios → FAQ → Cierre.
- **Forma del fondo por sección** (se declara con `<FieldZone state="…">`, no por posición): hero `chaos` · Digital Twin `head` · Métricas `orbit` · Comparador `versus` · Data `table` · Misión `mark` (la V) · Precios y FAQ `calm` · Cierre `robot`. M4 trae `chaos`, `table` y `orbit`; cada módulo siguiente trae las suyas.
- Referencia: [prototipo](https://claude.ai/artifact/QCGeEwVJ4dPPu6qmSRbYkv) y su copia en `docs/prototype-engine3d/` (`particles.js`, `escenas.js`, `fondo.css`, `escenas.css`, `Main.dc.html` v18).
- Reglas de diseño que no se discuten al portar: ninguna forma triangular o en V en el cuello o pecho de las cabezas; el avatar del Twin es abstracto (no representa a nadie); el texto solo afirma lo que el código hace.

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
  - La Mac es una etapa *pinned* de 5.3 pantallas: el recorrido del prototipo (3.4 de scroll) y el cierre (0.9). El bento usaba la aparición `.rv` (`engine/useReveal`); **M4 lo reemplazó por «Así puntúa»** (sus cifras no tenían respaldo).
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

## M4 · Fondo de partículas
Decisiones y alternativas en [[ADR_18_Campo_Particulas_Fondo]].
- **Componentes** (`field/`):
  - `FieldZone.tsx` + `zones.ts` (chunk inicial, ~0.3 KB gzip): marcan cada sección como zona y guardan su caja medida por el layout cacheado.
  - `FieldLayer.tsx` + `FieldEngine.ts` + `states.ts` + `config.ts` + `field.css` (chunk diferido, 4.4 KB gzip): canvas 2D, partículas, formas y calidad por tier.
- **Capas dentro del `<main>` aislado**: `-2` fondo de color (`.vb-field-bg`, el `--bg` de la landing) · `-1` canvas 2D · secciones · `1` canvas 3D · `2` pantallas DOM. Las secciones migradas pasan a ser translúcidas **solo** bajo `html[data-field]` (`field.css`); sin campo la landing queda como en M3 (comprobado: 0 píxeles de diferencia con `?field=0`).
- **Formas**: `chaos` (hero), `table` (Data) y `orbit` (Métricas). El campo ordena las zonas por su `top` medido y pasa de una forma a la siguiente mientras el borde superior de la sección cruza del 90 % al 20 % del viewport. Las secciones sin migrar no son zonas: son opacas y, si ninguna zona está en pantalla, el campo no dibuja.
- **Reloj y rendimiento**:
  - Tarea `write` de `FrameDriver`; sin rAF propio ni lecturas de layout; partículas en `Float32Array` y salida de las formas en `Float64Array` (con objetos `{x, y}` se asignaban ~12 MB/s de basura: 1.4 MB/s ahora).
  - Una partícula se dibuja o no según un umbral aleatorio propio (regulador por umbral, desde M6); los grupos de color siguen siendo tramos contiguos para cambiar de estilo pocas veces.
  - Cantidad por tier (ancho / angosto): alto 4200 / 1700 · medio 2600 / 1200 · bajo 1000 / 600. DPR máx 1.5 / 1.25 / 1. Mezcla aditiva en oscuro solo en el alto.
  - Reposo: tras 2.5 s sin entradas el movimiento ambiente baja a 30 cuadros por segundo y a 15 tras 10 s. **Tier bajo y movimiento reducido: 0 cuadros en reposo**; las partículas van directo a su objetivo y se redibuja solo con scroll o resize.
  - Regulador: si el costo propio del campo pasa su presupuesto (4 / 3 / 2.5 ms) durante 40 cuadros baja la cantidad dibujada un 22 % (mínimo 35 %); la recupera tras 300 cuadros con holgura. Las que vuelven se ubican en su objetivo en vez de cruzar la pantalla.
- **Recorte al `<main>`**: el canvas es fijo y el `<main>` pinta encima del footer; el campo se recorta al borde inferior del `<main>`.
- **Puntero**: `scroll.pointer` suma `cx`, `cy` y `on` (mouse presente, `mouseleave` lo apaga). Solo mouse: en táctil no hay rechazo ni líneas.
- **Ciclo de vida**: `FieldEngine.dispose()` baja la tarea, el `ResizeObserver`, el `MutationObserver` (tema oscuro), el seguimiento del layout y `data-field`. Al ir a `/login` y volver: 0 canvas, 0 tareas, 0 elementos medidos, y vuelve a 1 canvas.
- **Sin WebGL**: el campo se muestra igual (tier heurístico); es 2D.
- **Verificación (2026-12-07)**: ver [[Bitacora_refactor-m4-particle-field]].

### Así puntúa (reemplaza al bento de M3)
- **Qué es** (`sections/ScoreBlock.tsx`, `styles/score.css`, `i18n/score.es.json`): explica la rúbrica del puntaje bajo la Mac, en el prototipo `#puntaje`. Barra de niveles (Trainee 0–25, Junior 26–45, Semi-senior 46–70, Senior 71–85, Staff 86–100) con los seis candidatos de ejemplo, el umbral que mueve quien lo usa (slider 40–90), el descarte automático (apagado) y lo que resta puntos (−15, −20, máx. 10). Se fue el bento (94.8 %, −70 %, "más de 500 000 currículums", "Llama 3.3"): eran cifras sin respaldo. El subtítulo de la sección también cambió porque prometía "precisión de la IA" y "tiempo ahorrado".
- **Cada afirmación tiene respaldo en el código**: niveles y penalizaciones son la rúbrica del prompt `cv_scoring` (`20260914121400_reference_data.sql`); la regla de bandas es `server/domain/scoring.py → fit_tier` (alto ≥ umbral; medio, `medium_band_width` = 20 puntos por debajo; bajo, el resto); el descarte solo aplica a bajo y viene apagado (`tenant_settings.auto_reject_enabled`, `default false`). El umbral inicial del control es **75** (el de un tenant es 70): así Ana (72) queda en "medio", igual que en la tabla de Data y el dashboard de la Mac.
- **Carga**: chunk diferido (1.9 KB + 1.3 KB de CSS gzip) que se pide después de `load` en un momento ocioso (`engine/idle.ts`). **Sus textos en español van en el chunk** (`addResourceBundle`) para no sumar al JS inicial; el inglés está en `en.json`, que ya es diferido. Hasta que llega, un hueco (`.sc-ph`) reserva su alto medido por ancho: diferencia ≤ 7 px de 390 a 1920, CLS 0.
- **Si el chunk no llega** el bloque se omite (`lazy(...).catch`): un `lazy` que falla sin captura desmonta toda la landing. Lo mismo vale para `DashMac` y `DashMock`, que **hoy no tienen** esa guarda (pendiente, ver bitácora).
- **Sin animar layout**: la línea del umbral se mueve con `transform` (`--th` en % de la pista, con unidades de contenedor `cqw`) y sin transición con movimiento reducido. La aparición usa `.rv` con su propio observer (el de la sección ya había recorrido el DOM cuando el chunk llega).
- Los enlaces del menú y del footer a `#puntaje` ("Cómo puntúa") del prototipo se agregan en M8, junto con el reorden del navbar.

## M5 · Comparador
- **Componentes**:
  - `sections/ComparatorSection.tsx` reemplaza a `components/landing/ComparatorSection.jsx` (framer-motion, colores violeta/rosa fuera de la paleta), que se borró.
  - `screens/DashCompare.tsx` (chunk diferido, 0.9 KB gzip) es el dashboard del teléfono con la pantalla Comparador. `screens/CompareScreen.tsx` es esa pantalla, compartida con la Mac: M3 la tenía escrita dentro de `DashMac`.
  - `controllers/cmp.ts` es el controlador 3D; `screens/cmpMetrics.ts`, el contrato de medición (`y0`, `y1`) entre la pantalla y el controlador.
- **Etapa fija de 4 pantallas** (`CMP_PIN_VH`). `StageSlot` suma a `pinned` una clase para el contenedor fijo, contenido a los lados de la etapa (`before`/`after`) y un envoltorio de la etapa (`frameClass`): el comparador es una grilla de tres columnas (tarjeta A · iPhone · tarjeta B) más la barra de análisis. El motor ya medía una etapa desplazada dentro del sticky, así que no cambia nada en `layout`.
- **Guion** (`controllers/cmp.ts`, todo desde el progreso, igual hacia atrás): el teléfono entra girando y se balancea (azul, `assets.phone('blue')`); el dashboard elige A, elige B, pulsa «Iniciar comparación», analiza y muestra los resultados (`data-cmp` 0–4, `data-press` y el desplazamiento del contenido); entran las dos tarjetas con su anillo de score y la barra con los pasos y el ganador. Solo se escribe cuando cambia el valor y las variables CSS van en cada elemento que las usa. Con movimiento reducido las tarjetas no se deslizan.
- **Medición**: `DashCompare` mide al montar, con las fuentes y al cambiar de idioma, con los resultados abiertos (`data-measure` + `data-cmp="4"`). `.scroll-in` del teléfono lleva `position: relative`: sin eso `offsetParent` se salta el contenedor y la cadena de `offsetTop` suma los offsets de toda la página (el contenido salía desplazado 11 600 px).
- **Por debajo de 1100 px** las tarjetas pasan debajo del teléfono (`.cmp-mob`). Sin WebGL el tramo mide una pantalla y las tarjetas y la barra se ven completas.
- **Forma *versus* del fondo**: dos grupos que giran a los lados del teléfono (teal a la izquierda, naranja a la derecha) y un puente de puntos entre ellos. El color sale del lado (bloques de 16 partículas alternados, `SIDE_BLOCK_BITS`) y no del grupo: así el regulador de costo, que recorta el final de cada grupo, no desbalancea los lados. Se declara con `sides: true` en `states.ts`.
- **Afirmaciones respaldadas**: «ventajas de cada uno, un ganador sugerido y el porqué» es la salida del prompt `versus` (`advantage_a`, `advantage_b`, `winner`, `reason`, `verdict`); «Disponible en el plan Agency» es `comparisons` = deshabilitado en starter e ilimitado en agency ([[Planes_y_Limites]]). El botón «Probar Versus AI» lleva a `/onboarding`, igual que el del hero. Los dos candidatos y sus datos son de muestra, como los de Data.
- **Verificación (2026-12-07)**: ver [[Bitacora_refactor-m5-comparator]].

## M6 · Digital Twin
Decisiones del fondo en [[ADR_18_Campo_Particulas_Fondo]]; verificación en [[Bitacora_refactor-m6-digital-twin]].
- **Componentes**:
  - `sections/DigitalTwinSection.tsx` (chunk inicial, solo el marco) reemplaza a `components/landing/DigitalTwinSection.jsx`, que se borró. Un hueco con el alto exacto del tramo fijo (3.9 pantallas; 3.4 en angostas) reserva el lugar hasta que llega la escena.
  - `sections/TwinScene.tsx` (chunk diferido, 5.8 KB + 2.4 KB de CSS gzip): título, CV de ejemplo, hueco de la cabeza, selector de candidato, entrevista y las cuatro razones. Textos en español dentro del chunk (`i18n/twin.es.json`); inglés en `en.json`.
  - `twin/script.ts`: el guion de la entrevista. `field/twin.ts`: el estado que comparte con la cabeza. `field/shapes/head.ts` y `headModel.ts`: la cabeza.
- **Guion**: tarea `write` de `FrameDriver`; el scroll avanza la conversación (pregunta → "pensando" → respuesta tipeada con las palabras del CV marcadas y el pasaje que la respalda resaltado) y, pasado el 88 %, aparecen tres preguntas para probar. No mide nada: las cajas del hueco de la cabeza y de los pasajes salen del layout cacheado. Escribe en el DOM solo cuando cambia algo. Con movimiento reducido se ve la entrevista completa en una pantalla.
- **Cabeza** (forma `head` del campo): María y Carlos en 3D (relieve, luz, peinado, anteojos), con mirada al mouse, parpadeo, mirada hacia arriba al pensar y boca que se mueve al responder; etiquetas del CV que orbitan y se encienden con la respuesta; etiqueta punteada "no figura"; haz de puntos desde el pasaje a la frente. `headModel.ts` es un puerto de `makeHead` (con la misma semilla da los mismos puntos que el prototipo hasta la barba inclusive; el cuello, los hombros y la línea de la barbilla se corrigieron en M10, ver abajo). Carlos aparece primero.
- **Motor del campo**: las formas con comportamiento propio declaran un `ShapeFx` (`states.ts`) y viajan en su chunk: el campo lo pide cuando una zona usa la forma, y mientras no llega (o no hay partículas suficientes: tier bajo, móvil de tier medio) la zona se ve como el caos del hero. Los puntos de la cabeza se asignan a las partículas ordenados por color, así el motor cambia de estilo unas pocas veces por cuadro. Nada se asigna por cuadro (0.6 MB/s de basura con la cabeza en pantalla).
- **Regulador por umbral**: cada partícula tiene un umbral aleatorio y se dibuja si `umbral < calidad`. Antes se recortaba el final de cada grupo de color, lo que en la cabeza habría borrado rasgos enteros (pupilas, anteojos); ahora la cara se sigue leyendo al 37 %.
- **Afirmaciones respaldadas**: el gemelo responde en primera persona con el prompt `digital_twin` ("estrictamente la información del CV"; si no está, "no tienes experiencia en eso"); recupera los fragmentos del CV más cercanos a la pregunta por embeddings (`_retrieve`, y guarda `retrieved_chunk_ids`); corre en Groq con Gemini de respaldo ([[ADR_15_Proveedor_IA_Multi]]). **La app no devuelve citas ni resalta pasajes**: el resaltado y las citas numeradas de la escena son una ilustración y así lo dice la nota de la sección. Los dos candidatos, sus CVs y las respuestas son de muestra.
- **Textos que cambié respecto del prototipo**: la bajada ("Si algo no figura, lo dice", en vez de "no lo inventa"); "Respuestas con respaldo" → "Respuestas desde el CV" y "Ningún CV se pierde" → "Cola con reintentos" (la cola reintenta, pero no se promete que nada se pierda); la nota aclara que el resaltado ilustra.
- **Accesibilidad**: la conversación visible va oculta para lectores de pantalla; un resumen y una región `aria-live` (anuncia la respuesta de las preguntas de prueba al terminar) la reemplazan.

## M7 · Misión, Pricing y FAQ
Verificación en [[Bitacora_refactor-m7-pricing-faq-mission]].
- **Componentes** (`sections/`): `MissionSection`, `PricingSection` y `FaqSection` reemplazan a `components/landing/{Pricing,FAQ}.jsx`, que se borraron (la misión es nueva). Son secciones estáticas en el chunk inicial (ya no hay framer-motion en ellas); estilos en `styles/{mission,pricing,faq}.css` bajo `.vb`.
- **Fondo**: la misión es la forma `mark` (la "V" de VeeBot a la derecha del texto; a todo el ancho en pantallas angostas) y Pricing y FAQ, la forma `calm` (la deriva del caos a media velocidad y más tenue). En el orden actual la misión va entre el Digital Twin y los precios; en el orden final (M8) va después de Data.
- **FAQ**: acordeón con una sola respuesta abierta; cada botón lleva `aria-expanded` y `aria-controls`, y la respuesta cerrada es `inert` (queda fuera del árbol de accesibilidad y del orden de tabulación).
- **Textos respaldados por el código** (`landing.mission`, `landing.pricing`, `landing.faq`, en es y en):
  - Starter promete solo lo que la base impone: 3 consultas al asistente y 3 mensajes con el Digital Twin (`plan_entitlements`, de por vida), candidatos guardados 25 días, sin comparador y sin correos (`comparisons` y `emails_sent` deshabilitados). Agency: Digital Twin y asistente sin límite de plan, comparador, correos de entrevista y rechazo desde plantillas, candidatos sin vencimiento por defecto.
  - **Se sacó lo que el código no respalda**: "5 CVs al mes" (el backend y el seed dan ilimitado), "Sin exportación de datos" (hoy es gratis), "Soporte Prioritario WhatsApp" y "Soporte Comunitario" (canal sin confirmar), "Motor Llama 3.3" (ya no se usa) y "Poder ilimitado" (pasó a "Todas las funciones, sin límites de plan"). Ver [[Planes_y_Limites]].
  - FAQ: proveedores de IA ([[ADR_15_Proveedor_IA_Multi]]), rúbrica, PDF de hasta 10 MB con texto seleccionable (`MAX_PDF_BYTES`), descarte automático apagado por defecto, privacidad por organización, correos solo en Agency.
  - **Misión**: la redacción es la propuesta del diseño y **todavía no está confirmada por el producto**. El tercer pilar pasó de "Respuestas con respaldo" a "Respuestas desde el CV" por coherencia con el Digital Twin ([[Bitacora_refactor-m6-digital-twin]]).
- Los botones llevan a `/onboarding` (Starter) y `/upgrade` (Agency), como los viejos.

## M8 · Footer, orden final y pulido
Decisiones del campo en [[ADR_18_Campo_Particulas_Fondo]]; verificación en [[Bitacora_refactor-m8-footer-global-polish]].
- **Orden final** (`pages/LandingPage.jsx`, una `FieldZone` por sección): Hero (`chaos`) → Digital Twin (`head`) → Métricas con la Mac y «Así puntúa» (`orbit`) → Comparador (`versus`) → Data (`table`) → Misión (`mark`) → Pricing (`calm`) → FAQ (`calm`) → pie (`robot`). El campo ordena las zonas por su posición medida: reordenar la página es mover líneas. El menú (`LandingNav.LINKS`) sigue el mismo orden y no incluye la misión.
- **Footer** (`sections/SiteFooter.tsx` + `styles/footer.css`): dentro del `<main>` aislado como última sección; el fondo oscuro `.ft-bg` va en z −2 (debajo del canvas, z −1) y el contenido encima. El id es `cierre` porque `pie` choca con el `<symbol id="pie">` del dashboard. Solo enlaza a lo que existe (`/onboarding`, `/contact`, `/privacy`, `/terms` y anclas de la propia landing, con el desplazamiento de Lenis: `engine/anchor.ts`). La palabra «VeeBot» de puntos sigue al mouse con la caja cacheada y se anima solo mientras el pie está a la vista.
- **Flotantes** (`sections/FloatingActions.tsx` + `styles/floating.css`): volver arriba (anillo `--sp` y `data-on` escritos por una tarea `write`, con el alto del documento de `track()`) y cambio de tema. El anillo se llama `fb-ring` (no `ring`: choca con Tailwind). Reemplazan a `ScrollToTopBtn` y `ThemeController`.
- **Tema sin FOUC**: script inline en `index.html` con la regla de `ThemeContext` (`localStorage.theme` o esquema del sistema) antes de cualquier hoja o script de la app.
- **SEO**: `lang="es"`, `meta description` y JSON-LD (`SoftwareApplication` con los dos planes y `FAQPage`), derivado de los textos visibles.
- **Chat del Digital Twin sin layout shift**: `.gm-roll` apila los mensajes desde arriba y `twin/script.ts` lo desplaza con `transform` (`alto del chat − alto del contenido`, cajas cacheadas; la primera posición sin transición). Antes `flex-end` movía a los mensajes anteriores con cada mensaje y cada línea tipeada.
- **Limpieza**: sin `Deferred`, `Footer`, `ThemeController` ni `ScrollToTopBtn`; sin framer-motion en el código de la landing (las otras páginas lo siguen usando).

## M9 · Navbar con isla
Lógica en `engine/navIsland.ts`, uso en `sections/LandingNav.tsx`, estilos en `styles/landing.css`; verificación en [[Bitacora_refactor-m9-navbar-island]].
- **Tres modos según el scroll:** `top` (hasta 40 px: navbar completo), `shown` (compacto: la píldora de links) y `hidden`. Se esconde con **120 px de bajada continua** desde que apareció el compacto (con rueda: la 1ª vuelta deja el compacto, la 2ª lo esconde) y tras 0.45 s de compacto; vuelve con **2 px de subida** (6 en táctil). Constantes exportadas: `HIDE_RUN`, `SHOW_RUN`, `DWELL`.
- **No se esconde** con el menú móvil abierto, con foco de teclado dentro del navbar, ni mientras dura un desplazamiento pedido desde el navbar. Escondido, los links siguen en el árbol de accesibilidad y el foco de teclado abre la isla.
- **La isla:** tres resortes en JS (ancho, alto con achatamiento, presencia) que escriben `--gx --gy --gs --gp` solo mientras se mueven; el loop duerme en reposo (0 cuadros). Están en JS y no en CSS porque conservan la velocidad cuando el usuario invierte el scroll a mitad del recorrido.
- **Excepción documentada:** el ancho y el alto de `.nb-shell` se animan (es `position:absolute` con `contain: layout style`: ~40 layouts de ≤3 objetos por animación). Es lo que permite que borde, sombra y desenfoque sigan la forma sin deformarse.
- **Contenido:** cada link aparece cuando el borde de la isla lo cubre (`--t` por link, medido); del centro a los bordes al abrir y al revés al cerrar.
- **Regla de CSS:** las variables de la isla van en el elemento que las usa (`.nb-shell`, `.nb-mid`, `.nb-tg`), no en `.nb`: una variable heredada recalcula el estilo de todo el subárbol.

## M10 · Links de la isla, cuello del modelo y carteles de sección
Verificación en [[Bitacora_refactor-m10-navbar-twin-section-tags]].
- **Isla:** el tramo de aparición de cada link termina antes del final del recorrido (`--tk = 1 / min(0.22, 0.96 − t)`, `t ≤ 0.9`, medidos en `LandingNav.read()`). Con pendiente fija los links de las puntas (`t ≈ 0.84`) se quedaban en 0.70 de opacidad hasta que se apagaba el efecto. `--r` ya es el margen derecho del indicador del link activo: no reutilizarlo.
- **Carteles de sección** (`sections/SectionTag.tsx`, `sections/tagGlyphs.ts`, `styles/tag.css`): reemplazan al `.eyebrow` genérico (píldora con ícono de `lucide`). Cada uno es un objeto de su sección con un glifo de puntos que se ordena al entrar: celda de Excel (Data), dos cápsulas enfrentadas (Versus), avatar con voz del color del candidato (Twin), manifiesto con la V (Misión), ticket con perforación (Planes), burbuja con «?» → «✓» (Dudas) y campo de búsqueda con texto que se escribe (cierre). Un `IntersectionObserver` por cartel escribe `data-in` (ya entró) y `data-vis` (a la vista) sin estado de React; los movimientos de reposo solo corren a la vista, y los de puntos SVG duran unos ciclos y se calman (cuestan un recálculo por cuadro). Con tier bajo, movimiento reducido o `?poster=1` no hay animación y el cartel se ve completo. Las etiquetas son las mismas claves de i18n de siempre.
- **Paleta del modo claro** (`styles/palette.css`): una sala de color por sección (aqua, celeste/durazno según el candidato en el Twin, aqua hondo, teal-naranja en el Comparador, verde Excel, durazno, celeste, crema), en un `::before` con `z-index: −2` debajo del canvas de partículas, con los empalmes mezclados en `oklch` (`--m-*`) y los textos chicos oscurecidos para 4.5:1. Dentro de cada sala el tono se modula unos centésimos de luminosidad (colores relativos con fallback plano) y las preguntas terminan en un azul claro desde donde el pie cae al azul petróleo en 340 px (smootherstep en `oklab`, pasando por `#0B4650`). Estática: 0 costo medido. El modo oscuro no cambia. Detalle y tabla de tonos en [[Bitacora_refactor-m10-navbar-twin-section-tags]].
- **Navbar compacto con la medida de la píldora de links** (`LandingNav.read()` + `landing.css`): `--W`, `--H`, `--X` y `--CY` se miden de `.nb-pill` (no son números fijos) y la cápsula de la isla coincide con ella al píxel; el compacto no crece ni mueve los links. En móvil valen los números de la hoja de estilos (75 × 60, 14 px más abajo). Al medir algo que puede estar en transición, restar el `transform` vigente.
- **Cartel del Twin** (`sections/TwinTag.tsx`, `sections/twinMini.ts`): no es una etiqueta, es el gemelo en miniatura. El medallón es un canvas con los puntos del modelo real (`makeHeadPoints`, 520 por candidato) y los mismos colores que la cabeza grande; gira hacia el mouse, sigue con las pupilas, parpadea y reacciona a `twin.think` (mira hacia arriba, el anillo gira) y `twin.speak` (abre la boca, el anillo late, suben las barras de voz). Muestra el primer nombre del candidato (`cands[i].first`), que rueda al cambiar. Solo redibuja cuando algo cambia (la tarea `write` pide cuadros solo mientras algo se mueve). `--tw-ac` es un color registrado (`@property` en `twin.css`) que transiciona, y el cartel pierde el nombre y la voz en columnas angostas con `@container`. Clases `stw-*` (no `tw-*`: las usa el dashboard del gemelo).
- **Coronilla de Carlos sin vacío** (`headModel.ts`, solo Carlos): contorno por longitud de arco, mechones que cruzan el centro, relleno parejo de piel y pelo corto en la coronilla (`evenFill`, rejilla con jitter) y recorte final sacado del pelo y del cuello. Mapa de densidad: 10 → 0 celdas vacías con 4200 partículas (16 → 4 con 2600); María idéntica.
- **Modelo de la cabeza** (`field/shapes/headModel.ts`): el cuello nace del borde de abajo del mentón (`chinY`), se abre en una Bézier tangente al hombro, el hombro es una curva suave con la luz decreciente hacia afuera y el pecho un punteado que se desvanece; la línea de la barbilla de Carlos termina en la mandíbula (±0.40, antes ±0.62). Regla de diseño intacta: sin formas en V ni triangulares en el cuello o el pecho. Lo que se libera vuelve a la piel (el modelo completa hasta N).

## Estructura (`client/src/landing/`)
| Carpeta | Contenido |
|---|---|
| `engine/` | `anchor`, `navIsland` (modos y resortes del navbar), `math`, `quality`, `scrollStore`, `layout`, `FrameDriver`, `stageSlots`, `Stage`, `SceneRoot`, `Engine3D`, `fpsMonitor`, `ProjectedScreen`, `environment`, `webgl`, `debug`, `engine.css` |
| `three/` | Geometría procedural (`shapes`, `phone`, `mac`, `textures`), catálogo de materiales por tier y `assets` (todo se crea una vez por tier) |
| `dev/` | Banco de pruebas del motor, solo en desarrollo: ruta `/__engine` |
| `i18n/` | Textos que viajan con un chunk diferido en vez de `es.json` (`score.es.json`: «Así puntúa») |
| `field/` | Fondo de partículas (ADR-18): `FieldZone` y `zones` (chunk inicial), `FieldLayer`, `FieldEngine`, `states`, `config`, `twin` (estado compartido con el Digital Twin), `logo` (hueco del robot en el pie), `field.css` (chunk diferido) y `shapes/` (`head`, `headModel`, `robot`: formas con chunk propio) |
| `twin/` | Guion de la entrevista del Digital Twin (`script`) |
| `sections/` | Secciones de la landing: `SectionTag` y `tagGlyphs` (carteles de sección), `TwinTag` y `twinMini` (el cartel del Twin), `LandingNav`, `Hero`, `DataSection`, `MetricsSection`, `ScoreBlock` ("Así puntúa", diferido), `ComparatorSection`, `DigitalTwinSection` y `TwinScene` (diferido), `MissionSection`, `PricingSection`, `FaqSection`, `SiteFooter` (pie con el robot), `FloatingActions` y `LandingJsonLd` |
| `screens/` | Pantallas DOM que viven dentro de los dispositivos: `DashMock` (teléfono), `DashMac` (Mac, con `macMetrics` como contrato con el controlador) y datos de muestra; `DashCompare` (teléfono del comparador), `CompareScreen` (la pantalla, compartida con la Mac) y `cmpMetrics` |
| `ingest/` | Línea de tiempo de la ingesta del hero |
| `controllers/` | Controladores 3D de producción: `hero`, `mac` (y el guion de su pantalla, `macScreen`) y `cmp` |
| `styles/` | `tokens`, `landing`, `dash`, `tag` (carteles) y `palette` (colores del modo claro), todo bajo `.vb` |

Chunks: `engine/` sin three (FrameDriver, layout, stageSlots, quality, debug, webgl) puede ir en el chunk de la landing; `SceneRoot`, `Engine3D`, `fpsMonitor`, `Stage`, `ProjectedScreen`, `environment` y `three/` van en el chunk 3D diferido (147.0 KB gzip con three, medido aislado).

## Contratos del motor
- **Canvas**: uno solo, `position: fixed`, montado **dentro** del `<main>` aislado de `LandingLayout`, con `z-index: 1`.
- **Etapa**: `.st` (caja de la vista) con `.st-dom` (`z-index: 2`, `perspective`) adentro; las pantallas son `.pl.pl-screen.pl-phone|pl-mac` con `data-pl`.
- **Etapa *pinned***: contenedor pinned → primer hijo `.st-sticky` (`z-index: 2`, **sin fondo**) → `.st`. Se registra con `pin` y `sticky`. La etapa puede estar desplazada dentro del sticky (grilla, padding): el desplazamiento se mide con el layout, nunca por cuadro.
- **Fondo**: siempre en la sección, nunca en el sticky: el modelo se ve a través del sticky.
- **Redibujo**: una vista se redibuja si cambia su posición o tamaño, su progreso o lo que diga el controlador. El canvas es fijo: si la página se mueve y no se redibuja, el modelo queda atrás de sus pantallas DOM.
- **Primer cuadro de una etapa *pinned***: toma el progreso real, sin suavizado desde 0.
- **Nodos que un controlador guarda**: su `key` de React no puede depender del texto traducido.
- **Fondo de partículas**: canvas 2D con `z-index: -1` dentro del mismo `<main>` aislado, detrás de las secciones. Cada sección migrada va en `<FieldZone state="…">` (en `LandingPage.jsx`); reordenar la página es mover esas líneas. Una forma nueva se agrega en `states.ts` y se declara en el tipo `FieldState`. Las secciones migradas no tienen fondo opaco bajo `html[data-field]`; las que no, sí.
- **Dentro de una pantalla `.pl`, nunca `visibility: visible`**: usar `inherit`. Un hijo `visible` se pinta aunque la pantalla esté oculta, plano y a tamaño completo.
- **Render 3D solo si cambia la pose**: el progreso por sí solo no ensucia la vista. Mientras la pose está quieta, la sección anima DOM y el canvas conserva su cuadro.
- **Bloques fuera de pantalla**: hasta M7, lo no migrado y el footer iban en `Deferred` (`content-visibility`) porque sus animaciones infinitas costaban en toda la página. En M8 todas las secciones están migradas y `Deferred` se borró.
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
| `?field=0` | Siempre | Apaga el fondo de partículas: la landing queda como en M3 (comparación de paridad) |

`window.__veebot`:
- `freeze(t)` (también congela la línea de tiempo de la ingesta) y `setProgress(etapa, p)`.
- `loseContext(ms?)`: simula la pérdida del contexto; con `ms`, lo restaura después de ese tiempo.
- `adapt(-1 | 1)`: fuerza un paso del ajuste de calidad.
- `info()`:
  - **Motor**: tier, DPR, búfer, materiales, efectos, FPS, registro del monitor (`adaptLog`), renders.
  - **GPU**: draw calls, triángulos, programas, geometrías, texturas.
  - **Vistas**: rectángulos en píxeles de dispositivo y etapas.
  - **Digital Twin** (`info().twin`, solo mientras la escena está montada): candidato, `speak`/`think`/`beam`, etiquetas encendidas, etiqueta "no figura", si hay pasaje, caja de la cabeza y estado de la pregunta de prueba.
  - **Campo** (`info().field`): tier, modo quieto, tamaño, DPR, partículas y dibujadas, calidad del regulador, costo en ms por cuadro, cuadros dibujados, formas de las zonas, estado continuo `s` y si hay algo en pantalla.
  - **Fugas**, consultable aun sin motor montado: motores vivos, canvases (`canvases` y `fieldCanvases`), driver, observers y lo que quedó en GPU al último desmontaje (`lastDispose`). Ahí puede quedar 1 textura: la LUT DFG de three, que se libera con el contexto.

## Medición en hardware real
Las cifras de FPS y draw calls del 3D salen de hardware real, no de Chromium sin GPU.
1. Mac: `npm run dev -- --host` y abrir `http://localhost:5173/__engine?tier=high`.
2. iPhone (misma red Wi-Fi): abrir `http://<IP-de-la-Mac>:5173/__engine`. El tier se detecta solo; forzarlo con `?tier=`.
3. Recorrer la página entera con scroll y leer el HUD (abajo a la izquierda): `fps`, `calls`, `triangles`, `programs`, `canvases`, y `dpr`, `materials` y `adaptLog` para ver si el monitor bajó la calidad. Para medir los FPS sin ajuste automático, agregar `?adapt=0`; en un build de producción, también `?debug=1`.
4. Rendimiento en Chrome (Mac): DevTools → Performance → CPU 4× → grabar un scroll completo. Buscar avisos "Forced reflow" y la duración de los cuadros.
5. Safari (iPhone): Mac → Safari → Desarrollo → [iPhone] → Línea de tiempo, grabar el scroll.

## Relacionado
[[ADR_16_Motor_3D_Landing]] · [[ADR_17_Motor_3D_Sin_R3F]] · [[ADR_18_Campo_Particulas_Fondo]] · [[Frontend_Paginas]] · [[Ramas_Git]] · [[Bitacora_refactor-m0-engine-foundation]] · [[Bitacora_refactor-m0b-engine-without-r3f]] · [[Bitacora_refactor-m1-navbar-hero]] · [[Bitacora_refactor-m4-particle-field]]
