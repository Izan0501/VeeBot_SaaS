---
tipo: bitacora
dominio: git
estado: vigente
rama: refactor/m2-data-morph
actualizado: 2026-11-29
tags: [veebot, bitacora, frontend, landing, i18n]
---

# Bitácora — rama `refactor/m2-data-morph`

## 2026-11-29
- **Qué se hizo:** sección Data del prototipo ([[Landing_Motor3D]] → M2). La tabla del dashboard se convierte en una hoja de Excel y la hoja en un archivo CSV a lo largo de un tramo fijo, solo con CSS.
- **Archivos:**
  - Nuevos: `client/src/landing/sections/DataSection.tsx`, `client/src/landing/engine/usePinProgress.ts` y `client/src/landing/styles/data.css`.
  - Modificados: `client/src/landing/screens/sampleData.ts`, `client/src/landing/styles/{landing,tokens}.css`, `client/src/pages/LandingPage.jsx` y `client/src/locales/{es,en}.json`.
  - Borrado: `client/src/components/landing/DataIntelligence.jsx`.
- **Verificación:**
  - Paridad con el prototipo en 5 puntos del tramo, en claro y oscuro, a 1440 y 390.
  - Costo por cuadro con CPU 4×: ~4.6 ms.
  - 0 cuadros del driver en reposo; los únicos son de framer-motion en las secciones viejas.
  - JS inicial: 159.3 KB gzip. LCP desktop / móvil: 380 / 1944 ms. CLS: 0.
  - Typecheck y build en verde; lint baja de 260 a 258 problemas previos.
- **Pendientes:**
  - Revisar las claves en inglés `landing.data.*`.
  - Margen del JS inicial: 0.7 KB del presupuesto de 160. Las próximas secciones tienen que liberar peso (framer-motion de las secciones viejas) o ir diferidas.
