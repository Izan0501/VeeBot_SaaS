---
tipo: bitacora
dominio: git
estado: vigente
rama: refactor/m1-navbar-hero
actualizado: 2026-11-29
tags: [veebot, bitacora, frontend, landing, 3d, i18n]
---

# Bitácora — rama `refactor/m1-navbar-hero`

## 2026-11-29
- **Qué se hizo:** M1 de la landing ([[Landing_Motor3D]] → M1).
  - Navbar y hero del prototipo, con el iPhone 3D, la pantalla de ingesta en DOM y las hojas de CV.
  - Motor en producción, con arranque diferido.
  - Textos en `landing.*` (es/en).
  - Fuente Archivo con respaldo ajustado y precarga solo en `/`.
- **Archivos:**
  - Nuevos en `client/src/landing/`: `LandingRuntime.tsx`, `Scene3D.tsx`, `controllers/hero.ts`, `engine/{StageSlot.tsx, useEngineBoot.ts}`, `ingest/timeline.ts`, `screens/{DashMock.tsx, sampleData.ts}`, `sections/{LandingNav.tsx, Hero.tsx}`, `styles/{tokens,landing,dash}.css`.
  - Modificados en `client/src/landing/`: `engine/{Engine3D.ts, FrameDriver.ts, scrollStore.ts, engine.css}` y `dev/EngineLab.tsx`.
  - Resto de `client/`: `layouts/LandingLayout.jsx`, `pages/LandingPage.jsx`, `i18n.js`, `locales/{es,en}.json` y `vite.config.js` (plugin de precarga).
  - Borrados: `components/common/Navbar.jsx`, `components/landing/HeroSection.jsx`, `hooks/useActiveSection.js`.
  - Vault: [[Landing_Motor3D]], [[Frontend_Paginas]], [[Ramas_Git]].
- **Verificación:** tabla y detalle en [[Landing_Motor3D]] → Verificación de M1.
  - JS inicial: 158.5 KB gzip.
  - LCP móvil: 1.90 s. CLS: 0.
  - Paridad: 4 anchos, claro y oscuro, cuatro instantes de la ingesta.
  - Tiers, reduced-motion, sin WebGL y cambio de ruta: limpios.
  - Typecheck y build en verde; lint baja de 275 a 260 problemas previos (se borraron archivos que los tenían).
- **Bugs encontrados y corregidos durante el módulo:**
  - La sonda WebGL creaba el primer contexto dentro del render inicial: con SwiftShader y CPU 4×, una tarea de 770 ms. Pasó a después de `load`.
  - `--vh` dependía de un efecto: con el motor diferido, el hero crecía 124 px después de pintar (CLS 0.07). Ahora se fija al cargar el módulo.
  - Las mediciones dentro del teléfono y del navbar forzaban layout en el render inicial. Pasaron a después del primer cuadro.
  - `<link>` en un texto de i18next se toma como etiqueta vacía y perdía el estilo: se renombró a `<lnk>`.
  - El botón de menú compacto no quedaba centrado: `cqw` mide la caja de contenido, sin el padding.
  - El preflight de Tailwind fija `line-height: 1.5` y agrandaba el navbar: `.vb` vuelve a `normal`.
- **Pendientes:**
  - Decidir la precarga de la fuente (datos en [[Landing_Motor3D]]).
  - Revisar las claves en inglés.
  - Medir FPS y TBT en hardware real.
  - Reflows forzados por Lenis × secciones viejas (se van con M2–M6).
