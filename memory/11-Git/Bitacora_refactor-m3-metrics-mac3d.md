---
tipo: bitacora
dominio: git
estado: vigente
rama: refactor/m3-metrics-mac3d
actualizado: 2026-12-03
tags: [veebot, bitacora, frontend, landing, 3d, i18n]
---

# Bitácora — rama `refactor/m3-metrics-mac3d`

## 2026-11-29
- **Qué se hizo:** sección Métricas del prototipo ([[Landing_Motor3D]] → M3).
  - MacBook fija con el dashboard (sidebar nuevo, decisión 7) recorriendo Candidatos, Analíticas, Digital Twin y Comparador.
  - Bento de cifras con aparición al entrar en pantalla.
  - El inglés pasa a cargarse diferido.
- **Archivos:**
  - Nuevos en `client/src/landing/`: `sections/MetricsSection.tsx`, `screens/{DashMac.tsx, dashData.ts, macMetrics.ts}`, `controllers/mac.ts`, `engine/useReveal.ts`, `styles/{dash-mac,metrics}.css`.
  - Modificados en `client/src/landing/`: `Scene3D.tsx`, `engine/StageSlot.tsx`, `screens/sampleData.ts`, `styles/{dash,landing}.css`.
  - Resto de `client/`: `pages/LandingPage.jsx`, `i18n.js` y `locales/{es,en}.json`.
  - Borrado: `client/src/components/landing/AnalyticsSection.jsx`.
- **Verificación:**
  - Paridad en 6 puntos del tramo, en oscuro y a 390.
  - Tiers bajo y alto: 0 renders en reposo, Mac con 11 draw calls. Sin WebGL: dashboard plano.
  - Cambio de ruta con la Mac montada: GPU en 0. Inglés con carga directa y con cambio en caliente.
  - JS inicial: 159.6 KB gzip. LCP desktop / móvil: 396 / 1920 ms. CLS: 0.
  - Typecheck y build en verde; lint en 258 problemas previos.
- **Bugs encontrados y corregidos:**
  - Analíticas, Digital Twin y Comparador salían en blanco: faltaban sus reglas de visibilidad (en M1 solo se habían portado las de Importar y Candidatos).
  - El JS inicial pasaba el presupuesto (161.2 KB): el inglés iba en el bundle sin usarse.
- **Pendientes:**
  - Revisar las claves en inglés `landing.mac.*`.
  - Desfase de hasta ~15 px en el desplazamiento interno por la diferencia de fuente con el prototipo (registrada en M1).

## 2026-12-02
- **Reporte:** al pasar el final del tramo, la pantalla de la Mac se separa del cuerpo 3D y parece estirarse.
- **Diagnóstico (medido):** el motor no redibuja una vista que solo cambia de posición. La pantalla DOM se mueve con la página y el canvas conserva el último cuadro (hasta 225 px de desfase, al entrar y al salir del tramo).
- **Corrección:** `engine/Stage.ts` marca la vista como sucia cuando cambia x o y.
- **Pedido nuevo:** la Mac se cierra al terminar el recorrido y se reabre, mostrando el Comparador, al volver desde abajo ([[Landing_Motor3D]] → M3).
- **Verificación:**
  - La vista 3D coincide con la caja DOM al entrar, dentro y al salir del tramo (1440 y 390).
  - Secuencia cierre → salida → vuelta desde el pie de página capturada en 1440 y 390; la Mac reabre en el Comparador.
  - 0 renders en reposo, 11 draw calls (tiers bajo y alto). Sin WebGL e inglés sin cambios.
  - JS inicial: 159.65 KB gzip (presupuesto 160). Typecheck y build en verde; lint en 258.
- **Causa de que no se viera antes:** la paridad de M3 solo capturó puntos dentro del tramo fijo. Toda etapa se verifica también entrando y saliendo.
- **Pendiente observado:** a 390 los botones flotantes viejos tapan parte de la píldora "Comparar CVs" (se resuelve en M7 o antes si se pide).

## 2026-12-02 · scroll de la pantalla de la Mac
- **Reporte:** hay pantallas que se quedan clavadas y reaccionan recién al pasar a la siguiente; falta fluidez e inmersión.
- **Medición (1440×900, cada 100 px de scroll):** Digital Twin no tiene nada que desplazar (906 px de contenido en 910 visibles): unos 600 px de scroll sin cambios. Comparador: 165 px. La curva smoothstep más 2 % muerto frena cada tramo en los extremos, y el cambio de pantalla es un corte.
- **Diseño:** ver [[Landing_Motor3D]] → M3 → Guion de la pantalla.
- **Archivos:** nuevo `controllers/macScreen.ts`; cambian `controllers/mac.ts`, `screens/{DashMac.tsx,macMetrics.ts}`, `styles/dash-mac.css`, `sections/MetricsSection.tsx`.
- **Verificación:**
  - Cada 90 px de scroll cambia algo en la pantalla (mínimo 3,3 % de píxeles a 1440, 4,1 % a 390).
  - Misma pantalla yendo y volviendo; movimiento reducido, sin WebGL, oscuro e inglés en caliente correctos.
  - Traza del tramo (CPU 4×, build): estilo 0,76 ms por cuadro, 0 tareas de más de 16 ms. Los reflows forzados que quedan son de Lenis (`setScroll`).
  - 0 renders en reposo; JS inicial 159,64 KB gzip; lint en 258.
- **Bugs encontrados y corregidos:**
  - `--off` y `--gl` se escribían en la pantalla entera y recalculaban 1747 elementos por cuadro (3,37 ms de estilo). Van en `.mac-off` y `.pl-glare`.
  - (De M3) al cambiar de idioma quedaban dos píldoras activas: usaban el texto como `key`.
- **Observado, ajeno a este cambio:** `grainy-gradients.vercel.app/noise.svg` (sección vieja) responde 402.

## 2026-12-03 · stuttering al llegar a la Mac
- **Reporte:** mucho stuttering desde que se llega a la sección; pide mejorar el rendimiento sin perder calidad.
- **Medición con GPU real** (headless con ANGLE Metal, M4, 1470×830@2, tier alto): Chromium sostiene 60 fps (build y dev). El stuttering **no se reprodujo**; falta saber navegador y forma de probar.
- **Trabajo que sobra, medido:**
  - En reposo sobre la Mac, las secciones viejas y el footer siguen animándose fuera de pantalla: 180 a 300 pinturas/s, 20 a 25 % del hilo principal y hasta 278 ms/s de GPU.
  - Durante el recorrido el canvas completo se redibuja en cada cuadro aunque la pose 3D no cambie.
- **Plan:** suspender el render de lo que está fuera de pantalla (`content-visibility`) y dibujar en 3D solo cuando cambia la pose. Sin cambios de calidad (DPR, materiales, MSAA).
- **Causa visible principal (bug del 2026-12-02):** la capa activa del dashboard se marcaba `visibility: visible` y se pintaba aunque la pantalla estuviera oculta. Al llegar a la sección aparecía el dashboard completo, plano y sin proyectar, hasta que la tapa se abría. La verificación de ese día arrancaba con la pantalla ya encendida y no lo vio.
- **Cambios:**
  - `visibility: inherit` en las capas.
  - `sections/Deferred.tsx` y `styles/deferred.css`: Comparador, Digital Twin, Pricing, FAQ y footer con `content-visibility: auto`.
  - `engine/Stage.ts` ya no marca la vista sucia solo por avanzar el progreso; `controllers/mac.ts` pide render cuando cambia la pose; `engine/Engine3D.ts` hace un render más cuando algo se movió (apaga `will-change`).
- **Medido (GPU M4, 1470×830@2, tier alto):**
  - Reposo en la Mac: de 180-300 pinturas/s a 0; hilo principal de 205-250 a ~50 ms/s; GPU de hasta 278 a 5 ms/s.
  - Recorrido: hilo principal de 4,0 a 2,2 ms por cuadro; 0 renders 3D.
  - 60 cuadros presentados/s en todas las fases. En apertura y cierre el hilo de GPU figura 15-24 ms: es espera a Metal, no trabajo.
- **Verificación:** barrido de llegada y vuelta (112 puntos) sin pantallas mal pintadas; mismo alto de página; anclas del navbar a 80 px; redimensionar en el recorrido; tiers, sin WebGL, inglés, movimiento reducido. JS inicial 159,72 KB gzip (límite 160). Lint 258.
- **Entorno de QA:** SwiftShader dejó de crear contexto tras una limpieza de temporales; el headless usa la GPU real (`--use-angle=metal --enable-gpu`).
- **Pendientes:**
  - Confirmar en el equipo del usuario (navegador, build o dev): el stuttering no se reprodujo en Chromium headless.
  - Navbar entre 1024 y ~1200 px: "Inicio" queda fuera de la píldora (de M1, sin tocar).
- **Cierre del módulo:** typecheck y build en verde, lint en 258; LCP móvil / escritorio 1996 / 680 ms (móvil al límite del presupuesto), CLS 0; desmontaje al cambiar de ruta y banco `/__engine` correctos.

