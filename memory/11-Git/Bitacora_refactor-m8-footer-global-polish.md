---
tipo: bitacora
dominio: git
estado: vigente
rama: refactor/m8-footer-global-polish
actualizado: 2026-12-08
tags: [veebot, bitacora, frontend, landing, particulas, footer]
---

# Bitácora — rama `refactor/m8-footer-global-polish`

## 2026-12-08
- **Pedido:** M7 está integrado en `dev` (merge `41b250f`). M8 cierra la landing: el footer con el robot de partículas, el **orden final de las secciones**, el tema sin parpadeo, los datos estructurados y la limpieza de lo viejo.
- **Qué se hizo** ([[Landing_Motor3D]] → M8, [[ADR_18_Campo_Particulas_Fondo]]):
  - **Orden final** (`LandingPage.jsx`): Hero → Digital Twin → Métricas (Mac y «Así puntúa») → Comparador → Data → Misión → Pricing → FAQ → cierre. El menú sigue el mismo orden (la misión no está en el menú) y dice «Digital Twin».
  - **Footer** (`SiteFooter`): invitación a empezar, el robot del favicon hecho de partículas (forma `robot`, chunk propio de 3 KB gzip), enlaces, la marca «VeeBot» en puntos con un foco que sigue al mouse y el copyright. Va **dentro del `<main>` aislado**, como última sección, para compartir el contexto de apilado con el campo (siempre oscuro, también en tema claro). Con el campo apagado, en tier bajo móvil o hasta que llega el chunk, queda la imagen del favicon.
  - **Botones flotantes** (`FloatingActions`): volver arriba con un anillo que marca cuánto se leyó de la página, y el cambio de tema. Reemplazan a `ScrollToTopBtn` y `ThemeController`. El anillo y la visibilidad los escribe la fase `write` del driver (sin estado de React); el botón oculto no entra en el orden de Tab.
  - **Tema sin parpadeo**: script en el `<head>` de `index.html` con la misma regla que `ThemeContext` (lo guardado, o el esquema del sistema si no hay nada); más `lang="es"`, `color-scheme` y `meta description`.
  - **JSON-LD** (`LandingJsonLd`): `SoftwareApplication` con los dos planes y `FAQPage`, **derivados de los mismos textos que ve el visitante** (`landing.pricing`, `landing.faq`).
  - **Motor del campo**: zonas con tramo propio (`FieldZone ramp`: el pie es corto y empieza a formarse antes), `ShapeFx` con `spring`, `push`, `palette` y `dispose`, y un estilo con 7 salidas (alfa y tamaño aditivos). Detalle en el ADR-18.
  - **Limpieza**: se borraron `Deferred` (y su CSS), el `Footer` morado, `ThemeController` y `ScrollToTopBtn`, y la landing ya no usa framer-motion (las otras páginas sí).
  - **Arreglo de M6 que salió de esta medición** (ver abajo): la conversación del Digital Twin ya no mueve el layout.
- **Archivos:**
  - Nuevos en `client/src/landing/`: `sections/{SiteFooter,FloatingActions,LandingJsonLd}.tsx`, `field/{logo.ts,shapes/robot.ts}`, `engine/anchor.ts`, `styles/{footer,floating}.css`.
  - Modificados: `field/{FieldEngine,FieldZone,states,zones}`, `field/shapes/head.ts` (contrato nuevo), `sections/{LandingNav,TwinScene}`, `twin/script.ts`, `styles/twin.css`, `client/src/{pages/LandingPage.jsx,layouts/LandingLayout.jsx,locales/{es,en}.json}` y `client/index.html`.
  - Borrados: `sections/Deferred.tsx`, `styles/deferred.css`, `components/common/{Footer,ThemeController}.jsx`, `components/landing/ScrollToTopBtn.jsx`.
- **Verificación** (Chrome con GPU, DPR 2; la base es `dev` con M7):

| Prueba | Resultado |
|---|---|
| JS inicial | 154.24 → **148.87 KB** gzip (−5.37; margen 11.1 KB). Chunk del robot: 3.06 KB gzip, diferido. `three` fuera del inicial |
| fps con CPU 4× recorriendo toda la página (escritorio 1241 cuadros, móvil 1805) | **16.7 ms en todos los tramos, 0 % sobre 20 ms**, incluidos el Twin y el pie |
| Campo en el pie | 1.3 ms por cuadro (alto), 0.4 (móvil); en reposo 30 fps en alto y medio; **0 cuadros** en tier bajo, movimiento reducido, póster y bajo móvil |
| LCP desktop / móvil (CPU 4×, mediana de 5) | 292 → 292 ms / 1940 → 1900 ms; CLS 0.0000 |
| CLS recorriendo la página entera (CPU 4×) | 0.018 → **0.005** en escritorio y 0.077 → **0.005** en móvil; el chat del Twin pasó de 0.013 / 0.072 a **0** |
| Memoria | heap +0.38 MB tras 20 s de scroll; 1.3 MB/s en reposo, 1.5 MB/s en scroll |
| Ida y vuelta a `/contact` (5 veces) | canvases 2 → 0 → 2, tareas 6 → 0 → 6, cajas medidas 26 → 0 → 26; `data-robot` y `data-field` se sueltan; sin acumulación |
| Tema antes de React (guardado oscuro/claro y sin guardar con SO oscuro/claro) | los 4 casos coinciden con `ThemeContext` |
| Menú y pie | los 7 enlaces del menú y las 7 anclas del pie dejan la sección a 80 px del borde (el hero, en 0); ids sin duplicar; un solo `<h1>` y un solo `<footer>` |
| Flotantes | oculto arriba, aparece al scrollear, el anillo marca 0.491 donde corresponde 0.492, vuelve arriba y cambia el tema (se guarda) |
| JSON-LD | 2 ofertas (Starter 0, Agency 29) y 7 preguntas = las 7 visibles |
| Modos | `?field=0` y bajo móvil (600 < 900 partículas): imagen del robot visible; sin WebGL: el campo sigue (es 2D) |
| Typecheck y build; lint | en verde; de 249 a **245** (se fueron los componentes viejos). El lint no cubre TS: ahí rige `tsc` estricto |

- **Dos defectos que aparecieron al medir, y cómo se resolvieron:**
  - **Halo azul en el botón de volver arriba.** El SVG del anillo se llamaba `ring`, que es una utilidad de Tailwind (`box-shadow` de 3 px azul): en el prototipo no había Tailwind, en el repo sí. Se renombró `fb-ring`. **Regla:** al portar clases del prototipo, buscar choques con utilidades de Tailwind (`ring`, `container`, `hidden`, `block`, `border`, `shadow`, `filter`…). Se revisó el resto de `landing/`: no hay otro.
  - **El chat del Digital Twin movía el layout (CLS de M6).** `.gm-msgs` anclaba la conversación abajo con `justify-content:flex-end`: cada mensaje nuevo, y cada línea que ganaba una respuesta al escribirse, empujaba a los anteriores. Con el orden viejo el Twin quedaba fuera del recorrido de mi prueba y no se vio; con el Twin segundo, sí. Ahora los mensajes se apilan desde arriba en `.gm-roll` y el script lo baja con `transform` (`alto del chat − alto del contenido`, de las cajas cacheadas): misma posición que antes, pero deslizándose y sin layout shift. Un `ResizeObserver` despierta el driver cuando cambia el alto del contenido.
- **Decisiones de contenido del pie:** se sacaron las redes sociales (los enlaces eran `#`) y «Cookie Policy» (no existe). Quedan `/contact`, `/privacy`, `/terms` y los anclas internos. La bajada («Gemini puntúa, Groq conversa y la decisión es tuya») coincide con la `meta description`. «El plan Starter no tiene costo» sale de [[Planes_y_Limites]].
- **Fidelidad con el prototipo:** las partículas que flotan alrededor del robot (1 de cada 12) se dispersan por la pantalla con su propia deriva, no siguen la forma de calma (con ella dibujaban el nodo de rayos). Con menos de ~3200 partículas los puntos del robot crecen hasta 1.5× para que la silueta se lea en móvil.
- **Residuos conocidos, no de M8:**
  - CLS ≈ 0.005 en la carga del hero (`.dash .scroll`, 53 px): está igual en la base. Se arregla aparte.
  - Con un salto de scroll de 3700 px en móvil queda 0.008 (la línea de cita del Twin baja una línea al terminar de escribirse la respuesta). Recorriendo la página de a poco es 0.
  - El rótulo del menú «FAQ´s» (acento agudo en vez de apóstrofo) es un texto anterior.
- **Pendientes de producto** (siguen abiertos desde M7): la redacción de la misión sin confirmar; tope de CVs y exportación de Starter y canal de soporte ([[Planes_y_Limites]]); si Google y Groq usan el texto de los CVs para entrenar; textos en inglés pendientes de revisión.
- **No verificado:** teléfonos y GPUs reales, Safari y Firefox.
