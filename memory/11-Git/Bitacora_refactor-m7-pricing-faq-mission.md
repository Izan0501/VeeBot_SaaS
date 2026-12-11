---
tipo: bitacora
dominio: git
estado: vigente
rama: refactor/m7-pricing-faq-mission
actualizado: 2026-12-07
tags: [veebot, bitacora, frontend, landing, particulas, pricing]
---

# Bitácora — rama `refactor/m7-pricing-faq-mission`

## 2026-12-07
- **Pedido:** M6 está integrado en `dev` (PR #10). M7 migra Pricing y FAQ, suma la sección de misión y las formas del fondo que les corresponden. Las secciones siguen sin reubicarse (eso va en M8).
- **Qué se hizo** ([[Landing_Motor3D]] → M7, [[ADR_18_Campo_Particulas_Fondo]]):
  - `MissionSection`: por qué existe VeeBot y cuatro principios; a la derecha, el fondo dibuja la "V" (forma `mark`).
  - `PricingSection`: Starter y Agency con lo que la base impone realmente.
  - `FaqSection`: siete preguntas en un acordeón accesible.
  - Formas `mark` y `calm` del campo; secciones translúcidas bajo `html[data-field]` (`.pr` como Data y Métricas, `.fq` transparente).
  - Textos `landing.mission`, `landing.pricing` y `landing.faq` en es y en.
- **Archivos:**
  - Nuevos en `client/src/landing/`: `sections/{MissionSection,PricingSection,FaqSection}.tsx` y `styles/{mission,pricing,faq}.css`.
  - Modificados: `field/{states,zones}.ts`, `field/field.css`, `client/src/pages/LandingPage.jsx` y `client/src/locales/{es,en}.json`.
  - Borrados: `client/src/components/landing/{Pricing,FAQ}.jsx`.
- **Verificación** (Chrome con GPU, DPR 2; la base es `dev` con M6):

| Prueba | Resultado |
|---|---|
| JS inicial | 155.29 → **154.24 KB** gzip (−1.05; margen 5.76 KB) |
| fps con CPU 4× recorriendo la página (alto / medio móvil 390 / bajo) | 60 en los tres, p95 16.7 ms, 0 tareas largas |
| Campo | 1.9 ms por cuadro (alto), 0.5 (móvil), 0 cuadros en reposo en tier bajo y con movimiento reducido |
| Basura en la misión y los precios | 0.33 MB/s; heap estable |
| LCP desktop / móvil (CPU 4×, mediana de 5) | 316 → 292 ms / 1944 → 1936 ms; CLS 0 |
| FAQ | abre y cierra con mouse y con Enter, una sola abierta, `aria-expanded` y `aria-controls`, respuesta cerrada `inert` |
| Botones de planes | `/onboarding` (Starter) y `/upgrade` (Agency) |
| Claro, oscuro, 1440 y 390, inglés | sin errores ni desbordes |
| Sin WebGL, tier bajo, movimiento reducido | correctos; 0 cuadros del campo en reposo en bajo y reducido |
| Ida y vuelta a `/login` | 20 elementos medidos → 0 → 20; 5 tareas → 0 → 5 |
| Recorte al `<main>` con el campo hasta el final del `<main>` | 0 píxeles por debajo; con partículas arriba |
| Regresión: paridad `?field=0` (≤ 14 px de 1.3 M), comparador (0 renders en reposo, 30 draw calls, pérdida de contexto), Digital Twin | sin cambios |
| Typecheck, build; lint | en verde; de 255 a 249 (se fueron los componentes viejos) |

- **Textos que NO respaldaba el código y se sacaron** (decisión de contenido; cada línea se vuelve a poner cambiando el JSON):
  - Starter: "5 CVs al mes" (el backend y el seed dan ilimitado: decisión pendiente), "Sin exportación de datos" (hoy es gratis), "Soporte Comunitario".
  - Agency: "Soporte Prioritario WhatsApp" (canal sin confirmar), "Motor Llama 3.3 (70B)" (ya no se usa), "Cargas de PDF ilimitadas" y "Exportación" como diferenciales (Starter tampoco tiene tope y la exportación es gratis). Se sumó "Candidatos guardados por 25 días" / "sin vencimiento por defecto", que sí es una diferencia real, y "Todo lo del plan Starter".
  - La bajada de Agency pasó de "Poder ilimitado para reclutadores serios" a "Todas las funciones, sin límites de plan".
- **Pendientes de producto:**
  - **La redacción de la misión no está confirmada** por el producto (es la propuesta del diseño).
  - Las decisiones 1 y 3 de [[Planes_y_Limites]] (tope de CVs de Starter y exportación) y el canal de soporte: cuando se decidan, se reponen o se cambian las líneas de Starter y Agency.
  - Privacidad: el FAQ dice que Google y Groq procesan el texto de los CVs; falta confirmar si se usa para entrenamiento (cuota gratuita de Gemini).
- **Observado, no de M7:** `?poster=1` en `y = 0` da dos estados según la corrida, por la barra de navegación (hasta 53 píxeles en la zona del menú; el campo no interviene). Pasa desde M4 y no afecta al resto de las posiciones.
- **No verificado:** teléfonos y GPUs reales, Safari y Firefox.
- **Pendientes para M8:** el footer con el robot de partículas (forma propia), el reorden final de las secciones (Digital Twin segunda, misión después de Data), el menú ("DigitalTwin", enlaces del prototipo) y la limpieza (`Deferred`, JSON-LD, tema sin FOUC).
