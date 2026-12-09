---
tipo: bitacora
dominio: git
estado: vigente
rama: refactor/m9-navbar-island
actualizado: 2026-12-08
tags: [veebot, bitacora, frontend, landing, navbar, animacion]
---

# Bitácora — rama `refactor/m9-navbar-island`

## 2026-12-08
- **Pedido:** el navbar ya compactaba al scrollear (se van el logo, el idioma, «Login» y «Get Started»; queda la píldora de links). Falta que la píldora se **esconda al seguir bajando** (más de una vez) y **vuelva ante la mínima subida**, con una animación trabajada, no genérica: la de la **Dynamic Island** del iPhone, que sale de un óvalo y se agranda hasta ser el navbar.
- **Base:** el M8 está mergeado en `dev` según el equipo, pero el `dev` local seguía en `41b250f` (M7) al empezar. El trabajo se hizo sobre la rama del M8 (que contiene `2aa7d7e`), y solo toca `LandingNav.tsx`, `landing.css` y un archivo nuevo, así que aplica igual sobre el `dev` actualizado.
- **Qué se hizo** ([[Landing_Motor3D]] → M9):
  - **Tres modos** (`engine/navIsland.ts`, `createIntent`): `top` (hasta 40 px: navbar completo), `shown` (compacto) y `hidden`. Pasa a `hidden` con **120 px de bajada continua** desde que apareció el compacto (con rueda: la primera vuelta deja el compacto y la segunda lo esconde) y al menos 0.45 s de compacto visible. Vuelve a `shown` con **2 px de subida** (puntero fino) o 6 px (táctil, donde el dedo tiembla). La racha se reinicia al invertir el scroll.
  - **No se esconde** mientras: el menú móvil está abierto, hay foco de teclado visible dentro del navbar, o el desplazamiento lo pidió un link del navbar (se libera cuando el scroll queda quieto 0.35 s o el usuario toca rueda, pantalla o teclado). `y` se acota a [0, máximo] con la caja cacheada del documento (el rebote de iOS no cuenta como subida).
  - **La isla** (`createIsland`): tres resortes en JS, no transiciones CSS. Motivo: si el usuario invierte el scroll a mitad del recorrido, el resorte conserva la velocidad y da la vuelta con inercia; una transición CSS reinicia la curva y se nota el tirón.
    - **Ancho** (`gx`, k 250 / c 21, rebota ~6 %), **alto** (`gy`, k 300 / c 27, con un achatamiento de hasta 7 % según la velocidad del ancho) y **presencia** (`gs`, la escala con que asoma y se repliega, k 460 / c 25).
    - **Despliegue:** la cápsula (46×28, color del botón principal) asoma con rebote; 70 ms después el ancho arranca y el alto lo sigue 35 ms más tarde. **Repliegue:** el cuerpo vuelve a cápsula casi sin rebote y 220 ms después la cápsula se mete hacia arriba hasta desaparecer.
    - **Contenido:** cada link aparece cuando el borde de la isla lo cubre (umbral `--t`, medido por link al montar, al cambiar el idioma y al cargar las fuentes): del centro hacia los bordes al abrir y al revés al cerrar, con desenfoque. El indicador del link activo aparece junto con su link. La cápsula es de tinta y se vuelve vidrio con el ancho.
  - **Geometría en CSS** (`landing.css`): `.nb-shell` toma ancho y alto de `--gx`/`--gy` entre la cápsula (`--SW`×`--SH`) y la píldora (`--W`×`--H`: 740×60; 75×60 en móvil), y se repliega con `scale` y `translate` (propiedades individuales: no pisan al `transform` de la entrada desde el navbar grande, que sigue igual). Las variables van en la cápsula, en `.nb-mid` y en `.nb-tg`, no en `.nb`: así un cuadro recalcula el estilo de ~10 elementos y no el de todo el navbar.
  - **Accesibilidad:** escondido, los links siguen en el árbol de accesibilidad (sin `visibility:hidden`) y el foco de teclado sobre ellos abre la isla. Con movimiento reducido no hay recorrido: cambia de estado de una vez y se desvanece en 0.2 s.
  - **Arreglo de paso:** en compacto, `.nb-in` (80 px de alto, `pointer-events:auto`) tapaba los clics del contenido que pasaba por esa franja. Ahora solo la píldora y el botón de menú reciben el puntero; escondido, ninguno.
- **Archivos:** nuevo `client/src/landing/engine/navIsland.ts`; modificados `client/src/landing/sections/LandingNav.tsx` y `client/src/landing/styles/landing.css`.
- **Excepción a «solo transform, opacity y clip-path»** (decisión): el ancho y el alto de la cápsula sí se animan. Es la única forma de que el borde, la sombra y el desenfoque de fondo sigan la forma sin deformarse (`clip-path` no dibuja ni borde ni sombra, y `scale` no uniforme deforma el radio). Lo que lo hace seguro: la cápsula es `position:absolute` con `contain: layout style`, así que cada cuadro relayoutea 1–3 objetos y no mueve nada más. Medido abajo.
- **Verificación** (Chrome con GPU; la base es el build de M8):

| Prueba | Resultado |
|---|---|
| Modos con rueda real | 1ª vuelta de 100 px: compacto; 2ª: escondido; subir 8 px: visible; subir 3 + 3: visible; clic en un link: no se esconde en el trayecto y sí con dos vueltas después |
| Salto largo (6000 px) y subida de 10 px | escondido tras 0.45 s; la subida lo reabre |
| Interrupción a mitad del repliegue | el ancho iba a −6.2/s, llegó a 0.38 y volvió a abrir pasando por velocidad 0 (−2.0 → 0.9 → 2.8): sin tirón (salto máx de velocidad entre cuadros 2.9/s) |
| Cuadros con CPU 4× durante esconder y mostrar | máx 16.8 ms, **0 cuadros sobre 20 ms** (igual que la base) |
| Layout por animación | ~40 eventos de ≤3 objetos sucios, 3–7 ms con CPU 4× (la base: 0–1); estilo: igual que la base tras acercar las variables (antes +2.5 ms por cuadro) |
| CLS durante el recorrido | 0.0025 en M9 y en la base; la fuente es `.scroll` del hero, no el navbar |
| Cuadros pedidos con el navbar escondido y sin tocar nada (tier bajo, póster) | **0** en 2 s |
| Estado en reposo | arriba y compacto idénticos a M8 (compacto: 0 píxeles de diferencia en la píldora) |
| Ida y vuelta a `/contact` (4 veces) | tareas 6 → 6, cajas medidas 27 → 27; sin errores |
| Teclado | escondido, Tab abre la isla; con el foco dentro no se esconde; al soltar el foco sí |
| Movimiento reducido / tier bajo | sin recorrido (opacidad 0 ↔ 1) / sin desenfoque y funciona igual |
| JS inicial / CSS inicial (gzip) | +1.8 KB / +0.3 KB (146.45 / 27.0 KB con este método; presupuesto 160 KB) |
| Typecheck y build; lint | en verde; 245 problemas, igual que M8 |

- **Dos bugs que salieron de las pruebas y se corrigieron antes de entregar:**
  - **El foco de teclado no abría la isla.** La tarea leía el modo anterior *después* de que `reveal()` lo cambiara, así que la isla no veía la transición. Ahora lo lee antes.
  - **La píldora quedaba invisible tras volver al tope de un salto.** Con los resortes ya en reposo no se reescribían las variables CSS y `--gs` se quedaba en 0; la siguiente bajada abría una píldora de escala 0. Ahora cada transición marca las variables como pendientes de escribir.
- **Pendiente / límites:**
  - Con rueda y Lenis, un `−10` suelto mientras el scroll todavía baja suavemente no invierte la dirección (el destino cambia pero sigue bajando): es el comportamiento del scroll suave, no del navbar.
  - Los números de 120 px, 2/6 px y 0.45 s son criterio de diseño, no medidos con usuarios; están en constantes exportadas de `navIsland.ts` para ajustarlos.
  - **No verificado:** teléfonos reales (el temblor del dedo y el rebote de iOS están contemplados por diseño, no probados), Safari (soporte de `scale`/`translate` individuales y de `backdrop-filter` bajo `scale`) y Firefox.
