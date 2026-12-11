---
tipo: bitacora
dominio: git
estado: vigente
rama: refactor/m10-navbar-twin-section-tags
actualizado: 2026-12-08
tags: [veebot, bitacora, frontend, landing, navbar, digital-twin, particulas]
---

# Bitácora — rama `refactor/m10-navbar-twin-section-tags`

## 2026-12-08
- **Pedido** (M9 ya integrado en `dev`, commit `44edc9a`; base verificada con `git log`): (7) el empalme de la última sala con el inicio del pie se veía poco atractivo y había que aplicar los colores de fondo con más detalle; (6) el modo claro era un blanco grisáceo parejo y debía tener una paleta clara, atractiva y llamativa, como el modo oscuro (que no es negro); (5) la cabeza de Carlos Reyes en el Digital Twin tenía un espacio vacío justo en el medio; (4) el navbar compacto, al hacer el primer scroll desde el hero, **crecía** respecto de la píldora de links de arriba y debía conservar su tamaño; (3) mejorar a fondo los carteles que van sobre los títulos («Nuestra misión», «Tu primera búsqueda», etc.), que eran siete píldoras iguales con un ícono de librería y solo cambiaban de color; y, de la primera tanda: (1) al abrirse la isla del navbar, los links de las puntas («Inicio» y «FAQ's») salían opacos y borrosos unos 2 segundos antes de normalizarse; (2) en el Digital Twin, el modelo masculino tenía partículas de más en el cuello que se iban hacia los costados, y había que reubicar las partículas para que el modelo fuera fiel y nada genérico.
- **Qué se hizo** ([[Landing_Motor3D]] → M9 y M6):
  - **Links de las puntas** (`LandingNav.tsx`, `landing.css`). El tramo de aparición de cada link era `clamp((gp − t) × 4.5, 0, 1)`, con `t` = avance del ancho de la isla en que ya lo cubre. Los links de las puntas tienen `t = 0.843`, así que a `gp = 1` llegaban solo a (1 − 0.843) × 4.5 = **0.70** de opacidad, con desenfoque de 1.8 px, y se quedaban ahí hasta que terminaba el resorte y se apagaban de golpe las reglas de la isla. Ahora cada link tiene su propia pendiente `--tk = 1 / min(0.22, 0.96 − t)` y `t` se acota a 0.9: todos llegan a 1 antes del final del recorrido. El indicador del link activo usa el mismo tramo.
  - **Cuello y mentón** (`field/shapes/headModel.ts`). El prototipo ya traía tres defectos, y el repo era fiel a ellos:
    1. La línea de la barbilla de Carlos medía ±0.62 con una mandíbula de ±0.40: dejaba una hilera de puntos fuera de la cara a cada lado (los puntos que «se desviaban hacia los costados»). Ahora termina donde termina la mandíbula (`hw(−0.985) − 0.012`).
    2. El cuello arrancaba en y = −0.88, dentro de la barba (Carlos) o del mentón (María). Ahora nace del borde de abajo del mentón (`chinY`: plano en −1 en Carlos, redondo en María).
    3. Los hombros eran un arco rígido con una nube de puntos sueltos debajo. Ahora el cuello se abre en una curva Bézier que entra tangente al hombro (sin codo), el hombro es una curva suave (casi plana junto al cuello, más inclinada hacia la punta) con la luz decreciente hacia afuera, y el pecho es un punteado que se desvanece con la profundidad.
  - El modelo completa hasta N con piel, así que lo que sobra del cuello (Carlos 649 → 502 puntos de cuello y hombros; María 528 → 457) vuelve a la cara. Nada cambia por encima de la barba: mismos números y mismo orden de sorteos.
  - **Paleta del modo claro** (`styles/palette.css`, nuevo; importado en `pages/LandingPage.jsx`). Medido antes: con el campo activo, un único color base (`.vb-field-bg`, `--bg` #F4F7F6) cubría toda la página y las secciones eran transparentes o blanco al 42 %, así que de la portada a las preguntas lo único con color eran las partículas. Ahora cada sección es una «sala» de color derivada de la marca:

    | Sala | Color | Detalle |
    |---|---|---|
    | Portada | aqua `#CFEFE7` | resplandor durazno detrás del teléfono y aqua más vivo arriba a la izquierda |
    | Digital Twin | celeste `#CDE8F3` con Carlos · durazno `#FFDFC7` con María | complementario de la cabeza: los puntos naranjas de Carlos se despegan del celeste y los teal de María, del durazno; se funde al cambiar de candidato |
    | Métricas | aqua hondo `#C3E8E3` | la MacBook gris se despega |
    | Comparador | `#E9F4F1` con teal a la izquierda y naranja a la derecha | los colores de A y de B |
    | Data | verde Excel `#D0ECDA` | |
    | Misión | durazno `#FFE1CA` | halo claro detrás de la V |
    | Precios | celeste `#CFE9F2` | tarjetas blancas y la oscura de Agency encima |
    | Preguntas | crema `#FFEFC6` | |
    | Pie | oscuro | arranca del crema pasando por un teal (en `oklab`, no turbio) |

    **Segunda pasada (el empalme con el pie y la aplicación de cada color).** Se midió el color de fondo de **toda la página** en una columna del margen izquierdo (mediana por bloques de 25 px, convertida a `oklch`) y apareció lo que a ojo no se veía:
    - El pie era el único salto brusco: la luminosidad caía de 0.95 a 0.20 en 200 px (−0.09 a −0.11 por 25 px) y en el medio la saturación subía a 0.07 con una franja de menta brillante (un neón); además quedaban ~280 px de crema vacía bajo la última pregunta.
    - Las salas eran losas planas: el Twin, un único `#CDE8F3` durante 2600 px; Métricas, `#C3E8E3` durante 4800 px; Data y Misión igual. Y el centro del Comparador (`#E9F4F1`, L 0.96) era el punto más blanco de la página.

    Qué se hizo:
    1. **Atardecer hacia el pie.** Las preguntas terminan en un azul claro (`--c-fqe` `#C6E4EA`), con la crema en la primera mitad. El pie parte de ese azul y cae al azul petróleo en 340 px con una curva smootherstep (9 paradas en `oklab`) pasando por un petróleo medio `#0B4650` (sin él, el medio era un gris pizarra). `padding-top` del pie 220 → 330 px **solo en claro**, para que el título blanco caiga sobre fondo oscuro; el oscuro no cambia.
    2. **Modulación dentro de cada sala:** sube y baja unos centésimos de luminosidad y corre unos grados de tono con colores relativos (`oklch(from var(--c-…) calc(l + .03) …)`), con la versión plana como fallback declarada antes. El Twin sigue al candidato (también la modulación). Además: calidez abajo a la izquierda en Misión, luz detrás de las tarjetas en Precios y luz arriba en Preguntas; el centro del Comparador pasa a `#DEF1EB`.
    3. **Contraste recalculado sobre lo medido**, no sobre los valores de diseño: al modular, algunos puntos quedaron más oscuros y los acentos chicos bajaban a 4.44. Se bajó un poco la profundidad de la modulación y de los resplandores, y los tokens a `--ink3` `#486269`, `--accent` `#066862`, `--warm` `#9E4106` y `--xl` `#0C6B36`: **peor caso 4.56** contra el tono más oscuro medido de cada sala (texto principal 5.46).

    Resultado medido: el salto máximo de luminosidad entre muestras de 25 px en toda la página hasta el pie es **0.018**; cada sala tiene su rango tonal (Twin ΔL 0.060, Métricas 0.037, Data 0.029, Comparador 0.081, Preguntas 0.048).

    Cómo funciona (todo estático, sin máscaras ni filtros):
    - Cada sección pinta su color en un `::before` con `z-index: -2`: queda **debajo** del canvas de partículas (−1), que se ve completo sobre el color (antes las secciones translúcidas iban encima del canvas). La sección en sí pasa a transparente y sin el borde de 1 px (que quedaba fuera del `::before` y dejaba una línea clara entre salas).
    - Sin cortes entre salas: arriba y abajo cada gradiente arranca y termina en la mezcla 50/50 de su color y el del vecino (`--m-*`). La mezcla va en **`oklch`**: en sRGB, durazno + celeste promedian un gris; en `oklch` el tono rodea por un verde pálido y el borde queda fresco.
    - `--c-twin` es un color registrado (`@property`) en `:root` que transiciona; `TwinScene` escribe `data-twin-cand` en `<html>` (y lo limpia al salir). Sin soporte de `@property` el cambio es de golpe.
    - Contraste: los textos chicos se oscurecen un paso en claro (`--ink3` #587079→#4D6670, `--accent` #0B7A75→#076C67, `--warm` #B94F0B→#A24307, `--xl` #107C41→#0D6E38) para llegar a 4.5:1 sobre el tono más oscuro (calculado con la fórmula WCAG). El modo oscuro no cambia (reglas bajo `:root:not(.dark)`).
    - Los anillos de los carteles (manija de Excel, muescas del ticket) toman el color de su sala (`--pg`). Sin campo de partículas queda tinte igual y la ola de la portada toma el color del empalme.
  - **Vacío en la coronilla de Carlos** (`headModel.ts`, solo Carlos; María no cambia). Se midió con un mapa de densidad por celdas de 0.1 dentro de la silueta: la coronilla (y ≥ 0.5) tenía 1–6 puntos por celda contra 10–50 en la cara, y la columna central tenía celdas con **0 puntos** (en la imagen, una muesca en el centro de la coronilla y un canal vacío debajo). Cuatro causas, todas del modelo del prototipo:
    1. **Contorno uniforme en `y`:** la bóveda, casi horizontal arriba, recibía casi ningún punto. Ahora va por longitud de arco (mandíbula uniforme en `y`, bóveda uniforme en el ángulo), con una sola tirada por punto como antes.
    2. **Mechones de pelo:** todos arrancaban a ≥ 0.03 del centro y ninguno lo cruzaba (`h0 = sd·(.03 + rnd·.1)`). Ahora arrancan alrededor del centro (`(rnd − .5)·.2`).
    3. **Piel al azar:** sin garantía de cobertura. Ahora un relleno parejo (rejilla con jitter, `evenFill`, con su propio generador sembrado por una tirada del principal) y un punteado de raíces de pelo corto en la coronilla (4.5 %, con línea de nacimiento), que es lo que el modelo describe («pelo corto»).
    4. **Recorte final al azar:** sacaba ~5 % de todos los tipos, trazos finos de los anteojos y los ojos incluidos. Ahora el sobrante sale del pelo y del cuello (muy densos).
    Resultado (celdas vacías dentro de la silueta, antes → después): N = 4200 (tier alto) 10 → **0**, con la columna central de 6 → 0; N = 2600 (tier medio) 16 → 4, con la columna central de 10 → 0 (las 4 restantes son celdas del borde, de 1 punto de promedio). María es **idéntica punto a punto** en 1700, 2600 y 4200. Los ojos, los anteojos y la boca de Carlos ganan puntos (+30 en rasgos, +29 en anteojos con N = 4200). La miniatura del cartel del Twin (520 puntos) usa este mismo modelo y también queda cubierta.
  - **Navbar compacto = la misma píldora** (`LandingNav.tsx`, `landing.css`). Medido antes: arriba la píldora de links mide 617 × 46 en (395, 17); al compactar, la cápsula pasaba a **740 × 60** (+122 px de ancho y +14 de alto) y los links **bajaban 14 px**. Ahora la cápsula toma exactamente la medida y el lugar de la píldora: `LandingNav.read()` mide su ancho y alto (`--W`, `--H`) y su centro (`--X` desde el medio de la pantalla, `--CY` desde arriba; el centro no es el de la pantalla porque el separador de la derecha ocupa lugar) y los escribe en el navbar; la entrada es un fundido bajo la píldora, sin escala. Los links no se mueven (se quitó la bajada de 14 px en escritorio). Se vuelve a medir con el idioma, las fuentes y el ancho (el inglés mide 606 px). En móvil no cambia nada (cápsula de 75 × 60 con el botón de menú, 14 px más abajo); las medidas en línea se quitan al pasar a móvil.
  - **Carteles de sección** (`SectionTag.tsx`, `tagGlyphs.ts`, `styles/tag.css`). Reemplazan al `.eyebrow` genérico. Idea: la landing trata de pasar del caos al orden (partículas que se ordenan, la cápsula del navbar que se abre), así que cada cartel es **un objeto propio de su sección** con un glifo hecho de puntos que se ensambla desde el desorden al entrar en pantalla, una etiqueta que se escribe letra por letra (Archivo con eje de ancho al 118 %) y un movimiento de reposo:

    | Cartel | Objeto | Entrada | Reposo |
    |---|---|---|---|
    | Data Intelligence | celda de Excel seleccionada con su manija de relleno | el recuadro se dibuja, los puntos se ordenan en la grilla | una barrida de luz recorre las filas |
    | VeeBot Versus AI | dos cápsulas enfrentadas (teal y naranja, los colores de A y B) | la cápsula se abre desde el centro, las letras llegan de lados alternados, un destello cruza al encontrarse | A y B se turnan |
    | Digital Twin | el gemelo en miniatura (ver «Cartel del Twin» abajo) | los puntos del medallón aparecen del centro hacia afuera y el anillo se abre | reacciona a la entrevista: mira al mouse, parpadea, piensa y habla |
    | Nuestra misión | manifiesto: la V de puntos (un trazo teal, otro cálido) en un cuadrado de tinta y una línea que se dibuja | las letras llegan desde el centro | una luz recorre la V |
    | Planes Simples | ticket con perforación y muescas; escalera de dos planes con el punto cálido en Agency | el ticket se imprime de izquierda a derecha | el punto de Agency centellea |
    | Resolver Dudas | burbuja de chat; la «?» de puntos se ordena en «✓» | asoma desde su esquina con resorte | (queda la tilde) |
    | Tu primera búsqueda | campo de búsqueda con lupa de puntos y aro de foco | el texto se escribe con el cursor sobre cada letra | un punto recorre la lupa y el cursor parpadea |

  - **Sin textos nuevos:** se usan las mismas claves de i18n (`landing.*.eyebrow`), así que no se afirma nada que el código no haga. El texto accesible es real (`.stag-sr`); las letras sueltas van `aria-hidden`.
  - **Cartel del Twin** (segunda pasada, `TwinTag.tsx` + `twinMini.ts`). El primer intento era un anillo de puntos con dos ojos, igual para los dos candidatos, y un ecualizador fijo: parecía un emoji y no sabía nada de la entrevista. Ahora el cartel es el gemelo en miniatura:
    - **Medallón = el modelo real.** Un canvas de 38 px dibuja los puntos de `makeHeadPoints` (520 por candidato; sin cuello ni hombros) con los mismos colores por tipo que la cabeza grande, así que Carlos se ve con sus anteojos y su barba y María con su pelo y sus labios. Se descartó antes una versión en cuadrícula 15×15 (salía de videojuego, no del estilo orgánico del modelo). El avatar sigue siendo abstracto: no representa a nadie.
    - **Reacciona a la escena:** gira hacia el mouse y las pupilas lo siguen (como la cabeza grande), parpadea cada 3–5.5 s, al *pensar* (`twin.think`) mira hacia arriba, sube las cejas y el anillo de estado gira; al *hablar* (`twin.speak`) abre la boca, el anillo late y las barras de voz suben. En reposo, un anillo fino y las barras como una onda quieta.
    - **El candidato:** su primer nombre (`cands[i].first`, el mismo dato que ya muestra el chat; sin textos nuevos) rueda al cambiar; las dos capas comparten celda, así que el ancho no cambia. La cabeza cruza de un candidato al otro en 0.45 s, y `--tw-ac` es ahora un color registrado (`@property`) que transiciona: el cartel, el título y el chat se funden en vez de saltar.
    - **Ancho:** la columna del título mide 321 px a 1280 y 251 a 1001. El cartel mide 318 px; con `@container` (en `.gm-h`) pierde primero el nombre (< 316 px) y después la voz (< 265 px).
- **Archivos:** `client/src/landing/sections/{LandingNav,SectionTag,TwinTag,twinMini,tagGlyphs,DataSection,ComparatorSection,TwinScene,MissionSection,PricingSection,FaqSection,SiteFooter}.ts(x)`, `client/src/landing/styles/{landing,tag,data,comparator,twin,mission,pricing,faq,footer}.css` y `client/src/landing/field/shapes/headModel.ts`.
- **Verificación** (Chrome con GPU, DPR 2; la base es el build de `dev` con M9):

| Prueba | Resultado |
|---|---|
| Opacidad de cada link tras abrir la isla | antes: Inicio y FAQ's se quedaban en 0.70 con blur 1.8 px hasta el apagado del efecto (~880 ms); ahora **todos en 1 y sin blur desde los 330 ms**, sin recaídas |
| Captura cuadro a cuadro de la apertura | a los 600 ms, con la píldora a su ancho, los siete links se ven nítidos |
| Gráfico frontal del modelo (4200 puntos) | sin puntos fuera de la mandíbula; el cuello nace bajo el mentón y se abre hacia los hombros, en los dos candidatos |
| Twin en la app (oscuro y claro, centrado y con la cabeza girada al mouse) | sin hilera suelta en el mentón; el cuello rota sin puntos sueltos |
| Máquina de estados del navbar | igual que en M9 (1ª vuelta compacta, 2ª esconde, subida mínima reabre) |
| Navbar compacto vs. píldora de arriba (1440, 1920, 1280, 1100 y en inglés) | cápsula y píldora iguales: **0,0 px** de diferencia de ancho y alto, y 0,0 px de corrimiento de los links |
| Navbar tras el cambio | máquina de estados, apertura de la isla y links de las puntas (opacidad 1 a los 330 ms) iguales que antes; móvil idéntico |
| Coronilla de Carlos: celdas vacías (4200 / 3200 / 2600 partículas) | 10 → 0 / 16 → 2 / 16 → 4; la columna central: 6 → 0 / 6 → 1 / 10 → 0 |
| Coronilla de Carlos en la app (claro y oscuro) | la bóveda cierra sin muesca, con el pelo corto de la coronilla; la miniatura del cartel también |
| María | idéntica punto a punto (1700, 2600 y 4200) |
| Paleta (2.ª pasada): salto máximo de luminosidad entre muestras de 25 px, de la portada al pie | 0.018 (el empalme con el pie, antes: −0.11 por muestra) |
| Paleta (2.ª pasada): contraste de los textos chicos contra el tono más oscuro medido de cada sala | peor caso 4.56 (ink3), 4.65 (accent), 4.58 (warm), 4.64 (xl); texto principal 5.46 |
| Paleta: recorrido completo con CPU 4×, con y sin las capas de color (2 corridas cada una) | **idéntico**: 16.7 ms por cuadro, p99 16.8 ms, 0–0.2 % sobre 20 ms, CLS 0.0001 |
| Paleta: modo oscuro, sin campo de partículas (`?field=0`) y móvil (390 px) | oscuro idéntico (sin tintes); sin campo y móvil con las mismas salas |
| Paleta: color del Twin al cambiar de candidato | `rgb(205,232,243)` → `rgb(255,223,199)` en ~400 ms; al salir de la landing el atributo se limpia |
| Carteles: los 7 en claro, oscuro y móvil (390 px) | se ven completos, sin desbordar; el del Twin se oculta en angosto como antes |
| Carteles: entrada cuadro a cuadro | celda, burbuja (la «?» → «✓»), búsqueda (texto escrito) y Versus grabados y revisados |
| Carteles: animaciones vivas | con el cartel a la vista: 0–14 (solo los de HTML corren sin fin); fuera de la vista: **0**; tier bajo, movimiento reducido y póster: **0** y el cartel completo |
| Carteles: CLS recorriendo la página | 0.0018 (antes 0.0025); ninguna fuente es un cartel (todo con `transform`, `opacity` y `clip-path`) |
| Color del cartel del Twin al cambiar de candidato | Carlos `rgb(185,79,11)` → María `rgb(11,122,117)` |
| Cartel del Twin: estados | reposo / pensando / hablando comprobados en capturas a 3× recorriendo el tramo fijo (pasa a pensando al 8 % y a hablando al 13.5 %) |
| Cartel del Twin: ancho | entero y sin desbordar de 1280 a 1920 px; sin nombre a 1100; sin voz a ~1000; oculto por debajo (como antes) |
| Cartel del Twin: costo | con el mouse quieto, 11 dibujos en 3 s (los parpadeos), 0 animaciones CSS; moviendo el mouse, ~45 dibujos por segundo; tier bajo, movimiento reducido y póster: un dibujo quieto |
| Cartel del Twin: CLS recorriendo el tramo | 0.0015; las fuentes son el hero y `gm-src`, no el cartel |
| JS inicial (gzip) | 146.45 → 147.92 KB (+1.47; margen 12.1 KB); CSS inicial 27.00 → 31.19 KB (`palette.css` 8.8 KB crudo); `headModel` compartido 3.87 → 4.32 KB |
| Chunks del Twin (gzip) | `TwinScene` 5.80 → 7.92 KB; la cabeza 6.52 → 2.97 KB + `headModel` compartido 3.87 KB (sin duplicar; se carga bajo demanda) |
| Chunk de la cabeza (gzip) | 6.52 → 6.69 KB |
| `tsc` y build; lint | en verde; 245 problemas, igual que M9 |

- **Decisión de rendimiento (carteles):** los movimientos de reposo de los puntos SVG (celda, Versus, V, ticket, ojos y boca del Twin) duran unos ciclos y se calman, no son perpetuos. Medido: animar `circle` con `transform-box: fill-box` cuesta un recálculo por cuadro (~20 ms/s solo en los ojos y la boca del Twin), mientras que las ondas y el ecualizador, que son HTML, cuestan ~0 y quedan sin fin. Además un movimiento perpetuo junto al título distrae mientras se lee.
- **Bug que salió de probar el redimensionado:** al volver de móvil a escritorio sin recargar, `--CY` quedaba en 54 en vez de 40, porque `.nb-in` todavía terminaba su transición de `transform` de 14 px cuando se medía. Se le resta el `translateY` vigente (`DOMMatrixReadOnly(...).m42`). **Regla:** al medir un elemento que puede estar en medio de una transición, restar el transform vigente o medir con `offset*`, que no lo incluye.
- **Lecciones de la 2.ª pasada de la paleta:** (1) medir el color de fondo de toda la página en una columna (`oklch`, por bloques) encuentra saltos y losas planas que a ojo no se ven; (2) una transición de claro a oscuro necesita longitud (300+ px) y una curva (smootherstep), y pasar por un color de la marca en el medio; mezclar en línea recta da gris o neón según el par; (3) al modular un fondo, recalcular el contraste contra el tono más oscuro **medido**, no contra el de diseño; (4) los colores relativos (`oklch(from …)`) con la versión plana declarada antes dan modulación con fallback gratis; (5) el padding que da espacio a un gradiente se restringe al tema que lo usa.
- **Lecciones de la paleta:** (1) un fondo de color por sección va **debajo** del canvas (`::before` con `z-index` negativo), no encima como una capa translúcida, o lava las partículas; (2) mezclar colores complementarios en sRGB da gris: mezclar en `oklch` y comprobar los empalmes uno por uno; (3) un borde de 1 px del elemento queda fuera de un hijo `inset: 0` y deja una línea; (4) la paleta es un sistema de variables (`--c-*`, `--m-*`): ajustar un tono es cambiar una línea; (5) el color complementario de lo que se dibuja encima (cabeza naranja sobre celeste, teal sobre durazno) da más legibilidad que cualquier contorno.
- **Lección del vacío de la coronilla:** un contorno muestreado uniforme en una coordenada deja sin puntos los tramos perpendiculares a ella (la bóveda era casi horizontal): muestrear por longitud de arco. Y para una cobertura sin huecos, un relleno estratificado (rejilla con jitter) en lugar de rechazo al azar. Medirlo con un mapa de densidad por celdas, a todos los tamaños de partículas que usa la landing (no solo al del tier alto).
- **Segundo choque de clases del proyecto:** mis clases `tw-*` del cartel del Twin chocaban con `.vb .tw-n { font-size:16px }` de `dash.css` (el dashboard del gemelo usa `tw-*`; `twin.css` ya lo advierte con su prefijo `gm-`). El nombre salía a 16 px en vez de 11.5. Prefijo propio `stw-*` (también en los `@keyframes`). **Regla:** antes de nombrar una clase o un keyframe, `grep` del nombre en todo `landing/styles`.
- **Para la próxima vez:**
  - Una curva de aparición con pendiente fija y umbral por elemento tiene que terminar antes del final del recorrido, o el último tramo nunca llega al valor pleno. Se vio solo en las puntas porque el resto llegaba antes; medir la opacidad de **cada** elemento, no la del centro.
  - «Puerto literal» no es «sin defectos»: el modelo aprobado tenía errores de geometría. Para corregir un modelo de puntos, graficarlo por tipo (`esbuild` del `.ts` y un canvas) es mucho más rápido que reconstruir y recorrer la landing.
  - Caso aparte: `puppeteer` `clip` es relativo al documento (sumar el scroll) y con `deviceScaleFactor` 2 `mouse.wheel` mueve la mitad.
  - Una animación CSS cuyo ícono viene de una librería (`lucide`) sobre una píldora no se vuelve «propia» por cambiarle el color: lo que la hace de la sección es que el cuerpo sea un objeto de esa sección. Para animar una forma de puntos, medir el costo en reposo con y sin los movimientos (`Performance.getMetrics`) antes de dejarlos perpetuos.
  - Un `animation` con `fill-mode: both` deja el último fotograma para siempre: para un efecto que dura una letra (el cursor que salta de letra en letra) no se usa `fill-mode`.
- **Pendiente / límites:**
  - Con la cabeza girada, el cuello y los hombros rotan junto con la cabeza (como en el prototipo): es un cuerpo rígido. Si se quiere un torso fijo que no gire, es otro cambio.
  - La equivalencia con el prototipo («0 diferencias con la misma semilla», M6) ya no vale para el cuello, los hombros y la línea de la barbilla, a propósito. Lo demás sigue igual.
  - Sin verificar: Safari, Firefox y teléfonos reales.
