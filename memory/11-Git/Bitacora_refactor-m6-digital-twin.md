---
tipo: bitacora
dominio: git
estado: vigente
rama: refactor/m6-digital-twin
actualizado: 2026-12-07
tags: [veebot, bitacora, frontend, landing, particulas, digital-twin]
---

# Bitácora — rama `refactor/m6-digital-twin`

## 2026-12-07
- **Pedido:** M5 está integrado en `dev` (merge `a80c5a6`). M6 es el Digital Twin: la escena fija con la cabeza de partículas, el CV y la entrevista, más la forma `head` del fondo. Las secciones siguen sin reubicarse (eso va en M8).
- **Qué se hizo** ([[Landing_Motor3D]] → M6, [[ADR_18_Campo_Particulas_Fondo]]):
  - Escena `TwinScene` (chunk diferido): título, CV de ejemplo, selector de candidato (Carlos primero), entrevista que avanza con el scroll, tres preguntas para probar al final y las cuatro razones. `DigitalTwinSection` es solo el marco, con un hueco del alto exacto del tramo.
  - Guion `twin/script`: tarea `write` del driver que no mide nada; escribe el DOM solo cuando algo cambia y le pasa su estado a la cabeza por `field/twin`.
  - Cabeza en 3D como forma `head` del campo, en un chunk propio: `headModel` es un puerto literal de `makeHead` y `head.ts` su runtime (mirada, parpadeo, boca, etiquetas, haz).
  - Motor del campo: formas con efectos propios y chunk propio (`ShapeFx`), regulador por umbral en lugar de recortar el final de cada grupo, `fallback` mientras la forma no llega.
  - Textos `landing.twin.*` (es dentro del chunk, en en `en.json`).
- **Archivos:**
  - Nuevos en `client/src/landing/`: `sections/{DigitalTwinSection,TwinScene}.tsx`, `twin/script.ts`, `field/twin.ts`, `field/shapes/{head,headModel}.ts`, `i18n/twin.es.json`, `styles/{twin,twin-frame}.css`.
  - Modificados: `field/{FieldEngine,states,zones}.ts`, `client/src/pages/LandingPage.jsx` y `client/src/locales/en.json`.
  - Borrado: `client/src/components/landing/DigitalTwinSection.jsx`.
- **Verificación** (Chrome con GPU, DPR 2; la base es `dev` con M5):

| Prueba | Resultado |
|---|---|
| Puerto de `makeHead` | 0 diferencias contra el prototipo con la misma semilla (N = 1700, 2600 y 4200, las dos variantes); se arma en 1–2 ms |
| JS inicial | 157.67 → **155.29 KB** gzip (−2.38: sale el componente viejo; margen 4.71 KB). Chunks: `head` 6.72 KB, `TwinScene` 5.75 KB + 2.38 KB de CSS, `FieldLayer` 5.34 KB (+0.74) |
| fps con CPU 4× recorriendo la página (alto / medio móvil 390 / bajo) | 60 en los tres, p95 16.7 ms, 0 tareas largas |
| Cabeza en pantalla, tier alto, CPU 1× / 4× | 60 fps; costo del campo 1.25 / 2.55 ms (presupuesto 4) |
| Cabeza en pantalla, tier medio, CPU 4× | 60 fps; 1.65 ms (presupuesto 3) con 2600 partículas |
| Cabeza en pantalla, CPU 12× | el regulador baja a 37 % de las partículas y sigue a 60 fps; la cara se lee (anteojos, ojos, nariz, boca) |
| Tier bajo | sin cabeza (1000 partículas no alcanzan): la zona usa el caos del hero; la entrevista funciona igual; 0 cuadros del campo en reposo |
| Basura con la cabeza en pantalla | 0.57 MB/s; heap tras GC +0.13 MB en 20 s |
| LCP desktop / móvil (CPU 4×, mediana de 5) | 312 → 308 ms / 1968 → 1956 ms; CLS 0 |
| Hueco de la escena | alto exacto del tramo (3.9 / 3.4 pantallas); lo de debajo, medido a 10 anchos (365 a 911 px) |
| Interacción | pregunta de prueba (se tipea, enciende etiquetas y resalta el pasaje), cambio de candidato, volver atrás limpia las preguntas, etiqueta "no figura" |
| Inglés, movimiento reducido (entrevista completa en una pantalla), sin WebGL | correctos, sin errores |
| Ida y vuelta a `/login` | 17 elementos medidos → 0 → 17; 5 tareas → 0 → 5; `twin` vuelve con Carlos |
| Chunk de la escena bloqueado | la sección queda vacía y el resto de la página sigue viva |
| Accesibilidad | un `h2` y cuatro `h3`; grupos con nombre; botones reales con `aria-pressed`; la conversación oculta se reemplaza por un resumen y una región `aria-live` |
| Campo: parity `?field=0` (≤ 15 px de 1.3 M), recorte al `<main>`, movimiento reducido, `?poster=1` | sin cambios (una corrida dio 2 píxeles distintos en la barra de navegación; repetida, idéntica) |
| Comparador (M5): renders en reposo 0, 30 draw calls, ida y vuelta, pérdida de contexto | sin cambios |
| Typecheck, build; lint | en verde; de 257 a 255 (se fue el componente viejo) |

- **Decisiones tomadas al portar** (el diseño visual no cambió):
  - **El resaltado y las citas numeradas son una ilustración.** El backend recupera los fragmentos del CV más cercanos a la pregunta (embeddings) y guarda `retrieved_chunk_ids`, pero **no devuelve citas ni marca pasajes**. La nota de la sección lo aclara ("el resaltado ilustra de qué fragmento del CV sale cada respuesta").
  - **Textos ajustados a lo que hace el código**: "Si algo no figura, lo dice" (el prompt lo instruye, no lo garantiza) en vez de "no lo inventa"; "Respuestas desde el CV" en vez de "con respaldo"; "Cola con reintentos" en vez de "Ningún CV se pierde". Se mantuvieron "Groq responde, con Gemini de respaldo" y "cada equipo en su espacio" (verificados en [[ADR_15_Proveedor_IA_Multi]] y [[ADR_05_IA_Solo_Backend]]).
  - **La cabeza necesita 1500 partículas** (`minN`): en tier bajo y en móviles de tier medio la zona usa el caos del hero.
- **Pendientes:**
  - Teléfonos y GPUs reales, Safari y Firefox: no probados. El Twin en móvil (390) se vio bien con tier alto; con tier medio es el caos del hero más la entrevista.
  - El enlace del menú dice "DigitalTwin" (es de M1); se revisa con el navbar en M8.
  - `DashMac` y `DashMock` siguen sin guarda de carga ([[Bitacora_refactor-m5-comparator]]).
  - Antes de M8 (el Twin pasa a ser la segunda sección) conviene pedir el chunk de la escena y el de la cabeza antes del `load` + ocio, o al acercarse: hoy llegan después de la carga.
