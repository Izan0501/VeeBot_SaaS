---
tipo: bitacora
dominio: git
estado: vigente
rama: refactor/m5-comparator
actualizado: 2026-12-07
tags: [veebot, bitacora, frontend, landing, 3d, particulas]
---

# Bitácora — rama `refactor/m5-comparator`

## 2026-12-07
- **Pedido:** M4 ya está integrado en `dev` (PR #7). M5 es el comparador: el iPhone fijo con la pantalla Versus AI y la forma *versus* del fondo de partículas. Las secciones siguen sin reubicarse (eso va en M8).
- **Qué se hizo** ([[Landing_Motor3D]] → M5):
  - Sección `ComparatorSection` con iPhone azul fijo entre las tarjetas de María y Carlos, barra de análisis y llamada a la acción; reemplaza al componente viejo (framer-motion y colores fuera de la paleta).
  - Dashboard del teléfono `DashCompare` y su pantalla `CompareScreen`, que ahora comparte la Mac (M3 la tenía duplicada dentro de `DashMac`).
  - Controlador `cmp`: el teléfono entra girando, el dashboard elige candidatos, analiza y muestra el veredicto; entran las tarjetas y la barra. Todo desde el progreso del scroll.
  - `StageSlot` acepta clase propia, contenido a los lados y envoltorio de la etapa dentro del contenedor fijo.
  - Forma `versus` del fondo ([[ADR_18_Campo_Particulas_Fondo]]): dos grupos teal y naranja a los lados del teléfono y un puente entre ellos.
  - Textos `landing.cmp.*` (es y en); la pantalla reutiliza `landing.mac.cmp.*`.
- **Archivos:**
  - Nuevos en `client/src/landing/`: `sections/ComparatorSection.tsx`, `controllers/cmp.ts`, `screens/{DashCompare.tsx, CompareScreen.tsx, cmpMetrics.ts}`, `styles/comparator.css`.
  - Modificados: `engine/StageSlot.tsx`, `field/{FieldEngine.ts, states.ts, zones.ts, field.css}`, `screens/{DashMac.tsx, sampleData.ts}`, `styles/{dash.css, dash-mac.css}`, `Scene3D.tsx`, `client/src/pages/LandingPage.jsx` y `client/src/locales/{es,en}.json`.
  - Borrado: `client/src/components/landing/ComparatorSection.jsx`.
- **Verificación** (Chrome con GPU, DPR 2, recorrido completo; la base es `dev` con M4):

| Prueba | Resultado |
|---|---|
| JS inicial | 159.81 → **157.67 KB** gzip (−2.14: sale el componente viejo con framer-motion; margen 2.33 KB). Chunks: `DashCompare` 0.89 KB, `Scene3D` +0.74 KB, `FieldLayer` +0.22 KB |
| fps con CPU 4× (alto / medio móvil 390 / bajo) | 60 en los tres, p95 16.7 ms, 0 tareas largas |
| Campo en el recorrido | 1.9 ms por cuadro (alto), 0.46 (móvil), 0 cuadros en reposo en tier bajo |
| Motor en el comparador | 0 renders en reposo; 30 draw calls (presupuesto < 40); 5 programas, 29 geometrías |
| LCP desktop / móvil (CPU 4×, mediana de 5) | 328 → 308 ms / 2004 → 1976 ms |
| CLS | 0 en desktop; en móvil 0.0003 en algunas corridas por el pie de la cola del teléfono del hero (`q-foot`, ya estaba en la base: 1 de 9 corridas) |
| Ida y vuelta a `/login` | 0 motores, 0 canvas, 0 etapas y 0 tareas al irse; vuelve a 1 motor y 3 etapas |
| Pérdida y recuperación del contexto WebGL | el motor vuelve con las 30 llamadas, sin pasar a `no3d` |
| Sin WebGL | el tramo mide una pantalla; tarjetas y barra visibles; teléfono plano |
| Movimiento reducido | tarjetas sin deslizamiento (`--x` en 0); sin cuadros del campo en reposo |
| Inglés, claro y oscuro, 390 / 1024 / 1440 | sin errores ni desbordes |
| Forma *versus* con el regulador al 61 % (CPU 12×) | los dos grupos siguen parejos |
| Pantalla de comparación de la Mac tras extraer `CompareScreen` | 37 píxeles distintos de 1.3 M |
| Paridad con la base y `?field=0` en 3 puntos | ≤ 23 píxeles de 1.3 M |
| `?poster=1` | capturas idénticas entre corridas |
| Memoria | basura en scroll 1.4 MB/s; heap tras GC +0.6 MB en 20 s |
| Typecheck, build | en verde; lint de 258 a 257 (se fue el componente viejo) |

- **Bugs encontrados y corregidos:**
  - El contenido de la pantalla del teléfono salía desplazado 11 600 px: sin `position` en `.scroll-in`, `offsetParent` se salta ese contenedor y la cadena de `offsetTop` suma los offsets de toda la página. En `DashMock` no pasaba porque su `.scroll-in` ya tenía un transform. Quedó `position: relative` en el teléfono.
  - La prueba de paridad comparaba contra una base que ya traía el campo; ahora ambos lados van con `?field=0`.
- **Observado, no de M5:** el pie de la cola del teléfono del hero se mueve ~10 px a los ~11 s en móvil lento (CLS 0.0003). Se pasa a revisar con el hero.
- **Decisiones de producto a confirmar:**
  - «Probar Versus AI» lleva a `/onboarding` (el prototipo llevaba al dashboard de demostración). El comparador está disponible solo en el plan Agency.
  - Los pasos de la barra («Leyendo ambos CVs…», «Ponderando evidencia…») son una ilustración del análisis, no pasos literales del backend.
  - Los candidatos, sus ventajas y los puntajes son de muestra.
- **No verificado:** teléfonos y GPUs reales, Safari y Firefox.
- **Pendientes:** M6 Digital Twin: el margen del JS inicial es 2.33 KB y las formas pesadas (cabeza) van en chunk propio.
