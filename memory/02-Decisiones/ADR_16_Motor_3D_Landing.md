---
tipo: adr
dominio: frontend
estado: aceptado
rama: refactor/m0-engine-foundation
actualizado: 2026-11-29
tags: [veebot, adr, frontend, landing, 3d, rendimiento]
---

# ADR-16 · Motor 3D de la landing: un canvas, un loop, cero lecturas de layout

> [!note] Reemplazado en parte por [[ADR_17_Motor_3D_Sin_R3F]] (2026-11-29)
> El canvas ya no es de React Three Fiber: three se usa de forma imperativa. El resto de las decisiones sigue vigente.

## Contexto
- El prototipo `engine3d` ([[Landing_Motor3D]]) crea un `WebGLRenderer` por etapa (hero, Mac, comparador), recalcula el entorno PMREM tres veces y corre un rAF permanente que lee `getBoundingClientRect()` por etapa en cada cuadro.
- La landing real es Vite + React 19 + Tailwind 3 + framer-motion, en JS. El refactor se hace en módulos M0–M7.
- `<View>` de drei 10.7.9 resuelve el multi-vista con *scissor*, pero llama a `getBoundingClientRect()` del elemento seguido **en cada cuadro y por vista** (`web/View.js:94`).

## Decisión
- **Un solo `<Canvas>`** de R3F, fijo, con `frameloop="never"`: el reloj vive en `FrameDriver` y llama a `advance()`. `resize={{ scroll: false }}`: R3F no vuelve a medir el canvas en cada scroll (lo hacía 50 ms después de cada desplazamiento, un reflow forzado).
- **Vistas propias por *scissor*** en lugar de `<View>`: cada etapa tiene su escena y su cámara, y su rectángulo se calcula con offsets medidos solo en resize/`ResizeObserver`/`fonts.ready` menos `scrollY`. Mismo resultado que `<View>`, sin lecturas de layout en el loop.
- **Sin drei**: con `<View>` descartado, lo único útil era `PerformanceMonitor`, que no sirve con render bajo demanda (cuenta los huecos entre renders como cuadros lentos). Se reemplaza por un monitor propio que solo mide cuadros consecutivos.
- **Entorno único**: el `studio()` del prototipo se calcula una vez con PMREM y se asigna como `envMap` de cada material. Desde three r163, con solo `scene.environment` el renderer ignora el `envMapIntensity` de cada material (usa `scene.environmentIntensity`), y el prototipo (r158) dependía de esos valores.
- **Exposición 1.12** (prototipo: 1.02). La iluminación por entorno de three r187 es ~8 % más oscura que la de r158 (dirección del reflejo con `pow4(roughness)`, muestreo nuevo del PMREM). Con 1.12 la diferencia contra el prototipo baja de 55 a 19 niveles en 12 regiones medidas. Los valores de los materiales se mantienen literales.
- **Pantallas en DOM proyectadas** (`ProjectedScreen`), con la matemática exacta de `Stage.draw`; el `transform` solo se escribe si la matriz cambió.
- **Calidad por tier** (bajo, medio, alto): detección con `detect-gpu` reutilizando el contexto de prueba (no crea un segundo contexto) y benchmarks servidos desde el paquete instalado por un plugin de Vite (sin pedidos a unpkg). Forzable con `?tier=`. La geometría se genera una vez por tier y no se regenera en runtime: el monitor solo baja DPR y efectos.
- **Contrato de apilado**: el canvas se monta dentro del `<main>` aislado; las etapas *pinned* van en un contenedor `.st-sticky` con `z-index: 2` y sin fondo propio, porque `position: sticky` crea su propio contexto de apilado y sin eso el canvas taparía las pantallas.
- **TypeScript solo en `src/landing/**`** (TS 6.0.3, por el peer `^5 || ^6` de i18next); el resto sigue en JS.
- **Code splitting por ruta** en `App.jsx` con `React.lazy`, sin cambiar el comportamiento de las páginas.
- Versiones fijadas: three 0.187.0, @react-three/fiber 9.8.2 (quitado en [[ADR_17_Motor_3D_Sin_R3F]]), lenis 1.3.29, detect-gpu 5.0.70, @fontsource-variable/archivo 5.3.0.

## Consecuencias
- Un solo contexto WebGL, un entorno calculado por carga y 0 reflows forzados durante el scroll (traza con Lenis).
- three sube de r158 a r187: la paridad de color se calibra con la exposición y queda documentada en [[Landing_Motor3D]] → Paridad.
- ESLint no cubre los `.ts/.tsx` sin `typescript-eslint` (dependencia no aprobada): el control de esos archivos es `npm run typecheck`.
- ~~Pendiente de decisión: quitar R3F.~~ Resuelto en [[ADR_17_Motor_3D_Sin_R3F]]: el chunk 3D pasó de 251.3 a 147.0 KB gzip con el mismo render.

## Relacionado
[[Landing_Motor3D]] · [[ADR_17_Motor_3D_Sin_R3F]] · [[Frontend_Paginas]] · [[Ramas_Git]] · [[Bitacora_refactor-m0-engine-foundation]]
