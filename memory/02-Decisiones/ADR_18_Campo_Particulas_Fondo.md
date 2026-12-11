---
tipo: adr
dominio: frontend
estado: propuesto
rama: refactor/m8-footer-global-polish
actualizado: 2026-12-08
tags: [veebot, adr, frontend, landing, particulas, rendimiento]
---

# ADR-18 · Fondo de partículas de la landing: un canvas 2D, zonas medidas, formas por sección

## Contexto
- El diseño aprobado en el prototipo ([[Landing_Motor3D]] → Diseño aprobado) reemplaza los fondos planos por **un campo de partículas** que "pasa del caos al orden" mientras se recorre la página: caos en el hero, tabla en Data, órbita alrededor de la Mac, y más adelante versus, cabeza del Digital Twin, la V de la misión y el robot del pie.
- El prototipo (`particles.js`, 679 líneas) tiene un `requestAnimationFrame` propio que corre siempre, lee `getBoundingClientRect()` de cada sección en cada cuadro, crea dos arreglos por partícula y por cuadro, y asigna formas a las secciones **por posición** (`ORD`). Nada de eso cumple los presupuestos de [[ADR_16_Motor_3D_Landing]].
- El pedido de producto: M4 aplica el fondo a lo ya migrado (hero, Data, Métricas); **no se reubican secciones todavía**, eso se hace al final. Los módulos siguientes suman cada uno su forma.

## Decisión
1. **Un canvas 2D aparte del WebGL.** El canvas único de [[ADR_16_Motor_3D_Landing]] sigue siendo el único contexto WebGL. El campo es un `<canvas>` 2D fijo con `z-index: -1` dentro del `<main>` aislado: queda detrás del contenido de las secciones (que pasan a ser translúcidas) y detrás del canvas 3D.
2. **Mismo reloj.** El campo es una tarea más de `FrameDriver` (fase `write`); no tiene `requestAnimationFrame` propio. Devuelve `true` solo mientras anima.
3. **Formas atadas a la sección, no a la posición.** Cada sección se envuelve en `<FieldZone state="…">`. El campo las ordena por su `top` medido (`layout.track`), así que **reordenar secciones es mover líneas en `LandingPage.jsx`**: no hay tabla de posiciones que mantener (en el prototipo era `ORD`).
4. **Cero lecturas de layout en el loop.** Cajas de zonas y del `<main>` vienen del layout cacheado; el tamaño del canvas, de un `ResizeObserver`. El puntero sale de `scroll.pointer`.
5. **Sin asignaciones por cuadro.** Partículas en `Float32Array`; los objetivos de cada forma se escriben en un búfer de salida compartido.
6. **Calidad por tier** (cantidad de partículas, DPR, mezcla aditiva, ambiente, puntero) más un **regulador propio** que baja la cantidad dibujada si el costo del campo pasa su presupuesto y la sube de a poco cuando sobra. Tier bajo y `prefers-reduced-motion`: sin cuadros en reposo; las partículas van directo a su objetivo y se redibuja solo con scroll o resize.
7. **Degradación limpia.** `html[data-field]` solo se pone mientras el campo está vivo. Las secciones son translúcidas únicamente bajo ese atributo; sin campo (tier sin soporte, error, otra ruta) la landing queda exactamente como en M3.
8. **Recorte al `<main>`.** El canvas es fijo y el `<main>` pinta por encima del footer (aún sin migrar), así que el campo se recorta al borde inferior del `<main>`; no tapa nada fuera de él.
9. **Formas pesadas, en chunks propios.** Cabeza, robot y compañía no entran en el chunk del campo: cada forma se carga cuando su zona existe.

## Formas con color por lado (M5)
Una forma puede declarar `sides: true` (la de *versus*): el color de cada partícula sale de su lado, no de su grupo de color. Los lados son **bloques de 16 partículas alternados** (`(i >> 4) & 1`): el estilo cambia solo al cruzar de bloque (unos 130 cambios por cuadro con 4200 partículas). Con el regulador por umbral de M6 ya no hace falta alternarlos para que el recorte sea parejo, pero se mantienen por el costo de los cambios de estilo.

## Formas con efectos propios y chunk propio (M6)
- **`ShapeFx`**: una forma con comportamiento propio (la cabeza del Digital Twin) declara `fx` en `states.ts`: dónde va cada partícula en cada cuadro, cómo se ve (opacidad, tamaño, color, trazo), un resplandor de fondo y un dibujo encima (etiquetas, ondas, haz). Su código y sus datos viajan en un chunk aparte (`shapes/head`, 6.7 KB gzip); el motor lo pide cuando una zona usa la forma. Mientras no llega, o no alcanzan las partículas (`minN`), la zona usa su `fallback`. El motor no conoce a la cabeza: solo llama a esas funciones, ponderadas por el peso de la forma en el cuadro.
- **Regulador por umbral**: cada partícula tiene un umbral uniforme en [0, 1) y se dibuja si es menor que la calidad. Antes se recortaba el final de cada grupo de color; con formas cuyo color depende del rasgo, eso borra rasgos enteros (las pupilas, los anteojos). Al subir la calidad, las partículas que vuelven se ubican en su objetivo.
- **Estilos ordenados por color**: los puntos de la cabeza se asignan a las partículas ordenados por color, así el motor cambia de estilo unas pocas veces por cuadro en vez de en cada partícula.
- **Estado compartido** (`field/twin.ts`): el guion DOM de la escena escribe un objeto mutable por cuadro y la cabeza lo lee; no pasa nada por React.

## Formas de cierre (M7)
`mark` (la "V" de VeeBot: dos brazos que convergen a la derecha del texto de la misión) y `calm` (deriva a media velocidad y menos opacidad, para precios y preguntas frecuentes) son formas sin estado propio: solo parámetros por partícula y una `at` sin asignaciones. Con ellas el campo cubre toda la landing salvo el pie (el robot llegó en M8).

## El robot del pie y las zonas con tramo propio (M8)
- **Forma `robot`** (`shapes/robot.ts`, chunk propio de 3 KB gzip): el robot del favicon hecho de partículas, en el hueco `.ft-logo` del pie. La silueta viaja como una grilla de 96 × 99 celdas comprimida (clases: contorno, cuerpo, naranja, violeta, ojos y sonrisa, pantalla); las partículas se reparten por el peso de cada celda y se ordenan por clase (pocos cambios de estilo por cuadro). Respira y los ojos siguen al mouse. **Una de cada doce flota** por toda la pantalla con su propia deriva (no sigue la forma de calma). Con menos de ~3200 partículas los puntos crecen hasta 1.5×.
- **Respaldo**: `minN: 900` y `fallback: 'calm'`. Con el campo apagado, en tier bajo móvil (600) o hasta que llega el chunk, la zona se ve como calma y la imagen del favicon queda visible. Mientras la forma está activa, `html[data-robot]` oculta esa imagen; `dispose()` suelta el atributo al desmontar el campo.
- **El hueco** lo registra el pie (`field/logo.ts`, `track()` con el layout cacheado); la posición en pantalla sale de la caja y de `scroll.y`, sin leer el DOM.
- **`FieldZone ramp`**: cada zona puede traer su tramo (`{start, span}` en fracción del viewport) para pasar a su forma. El pie es corto: el global (0.9 / 0.7) lo dejaba formándose cuando ya estaba terminando de pasar; con `[1.2, 0.75]` el robot se arma antes de llegar. El estado continuo del campo suma el paso de cada zona con su propio tramo.
- **Contrato de `ShapeFx` ampliado**: `spring` y `push` (cuánto se tensan los resortes y cuánto se apaga el rechazo del puntero mientras la forma está), `palette` (colores propios; el índice `10 + k` de un estilo es `palette[k]`), `dispose`, `at` que puede devolver `false` (esa partícula usa la `fallback`) y un estilo con **7 salidas** (alfa × y +, tamaño × y +: `base × factor + suma`) y la profundidad `zs`. La cabeza del Twin se adaptó (`spring 0.05`, `push 0.88`, sin suma).

## Alternativas descartadas
- **WebGL (Points) en el canvas 3D.** Mezcla el costo del fondo con el del modelo, obliga a un segundo pase por vista y no ahorra nada: el cuello de botella son las ~4 000 llamadas de dibujo en CPU, que en 2D se reparten bien por lotes. Se revisa si algún tier real no llega a 60 fps.
- **Un canvas por sección.** Multiplica búferes y contextos y corta las partículas entre secciones; el efecto es justamente el tránsito continuo.
- **Fondo CSS/SVG animado.** Sin interacción con el puntero ni forma entre secciones.

## Lo que mostraron las mediciones (2026-12-07, Chrome con GPU, DPR 2)
- **2D alcanza.** 60 fps parejos en recorrido completo con CPU 4× en los tres tiers (campo: 1.9 ms con 4200 partículas, 1.35 con 2600, 0.74 con 1200 en móvil); con CPU 12× el regulador baja a 47 % de las partículas y el monitor 3D a DPR 1.5. No hizo falta WebGL.
- **La basura se midió y se eliminó.** Las formas devolvían la posición en un objeto `{x, y}` y recibían dobles por argumento: ~12 MB/s de asignaciones por cuadro (muestreo del heap). Con arreglos e índices y salida en `Float64Array`: 1.4 MB/s, igual que la base. Regla del campo: **nada de objetos numéricos ni dobles por argumento dentro del loop**.
- **Degradación sin diferencias.** Con `?field=0` la landing es idéntica píxel a píxel a M3.
- **M8:** 60 fps parejos con CPU 4× en toda la página, también con el robot; 1.3 ms por cuadro en el pie; 0 cuadros en reposo en bajo, reducido y póster ([[Bitacora_refactor-m8-footer-global-polish]]).
- **Presupuestos:** JS inicial +0.26 KB con el campo (159.98 de 160) y 159.81 al reemplazar el bento por «Así puntúa» (diferido); LCP desktop 352 → 328 ms y móvil 2004 → 2000 ms; CLS 0.
- Detalle y límites de la verificación en [[Bitacora_refactor-m4-particle-field]].

## Consecuencias
- JS inicial: solo entran `FieldZone` y el registro de zonas (0.26 KB gzip); el campo y sus formas van en un chunk diferido (4.4 KB gzip) que se pide después de detectar el tier. **Quedan 0.19 KB de margen**: lo que sigue tiene que liberar peso (framer-motion de las secciones viejas) o ir diferido.
- Con campo activo en tier medio y alto el loop de `FrameDriver` ya no se detiene del todo (deriva ambiente); en reposo baja a 30 cuadros por segundo. En tier bajo y con movimiento reducido sigue habiendo 0 cuadros en reposo.
- Las secciones no migradas siguen opacas: el campo no se ve en ellas y no se dibuja mientras ninguna zona está en pantalla.

## Relacionado
[[Landing_Motor3D]] · [[ADR_16_Motor_3D_Landing]] · [[ADR_17_Motor_3D_Sin_R3F]] · [[Frontend_Paginas]] · [[Ramas_Git]] · [[Bitacora_refactor-m4-particle-field]]
