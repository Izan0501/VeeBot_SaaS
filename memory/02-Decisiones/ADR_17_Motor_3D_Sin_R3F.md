---
tipo: adr
dominio: frontend
estado: propuesto
rama: refactor/m0b-engine-without-r3f
actualizado: 2026-11-29
tags: [veebot, adr, frontend, landing, 3d, rendimiento]
---

# ADR-17 · Motor 3D sin R3F: three imperativo

## Contexto
- Después de M0 ([[ADR_16_Motor_3D_Landing]]), del `<Canvas>` de React Three Fiber solo se usaba el ciclo de vida del canvas. El loop, las vistas por *scissor*, el entorno, las pantallas proyectadas y el monitor ya eran propios.
- R3F registra el namespace completo de three (`extend(THREE)`), así que three no se puede recortar (*tree-shaking*) en el chunk 3D.
- Los módulos que faltan no necesitan nada de R3F ni de drei. M3 (Mac) y M4 (comparador) usan geometría procedural, el PMREM propio, pantallas DOM proyectadas y progreso de scroll propio. No cargan GLTF ni usan `<Html>`, `<Text>`, eventos 3D o controles de cámara.

## Decisión
- Se quita `@react-three/fiber`; drei ya se había quitado en M0.
- `Engine3D` crea el `WebGLRenderer` de three sobre su propio canvas. `SceneRoot` es un envoltorio de React que solo decide cuándo existe el motor.
- Se replica lo que R3F configuraba: tone mapping ACES, salida sRGB, fondo transparente y pixel ratio acotado por tier. La exposición sigue en 1.12.

## Motivo
- **Chunk 3D: 251.3 → 147.0 KB gzip (−104.3 KB, −41 %)**; minificado, 931 → 572 KB. La estimación previa era −106 KB.
  - La baja supera el peso de R3F (~75 KB con sus dependencias) porque, sin `extend(THREE)`, three se recorta: pasa de 404.6 a 278.2 KB en la suma gzip por módulo.
- **Mismo render**: en tier alto, las capturas de hero, comparador y Mac son idénticas píxel a píxel a las del motor con R3F (diferencia máxima 0).

## Costo asumido: el ciclo de vida a mano
Lo que hacía R3F ahora es código propio, verificado en [[Bitacora_refactor-m0b-engine-without-r3f]]:
- **Montaje idempotente** (StrictMode y recarga en caliente). Cada motor crea su propio canvas. Al desmontarse libera la escena y llama a `renderer.dispose()` y `forceContextLoss()`.
- **Desmontaje completo**: geometrías, materiales, texturas, PMREM, búferes de instancias, listeners, observers y la media query de DPR.
- **Resize**:
  - ResizeObserver con debounce de 100 ms; el cambio se aplica al principio del cuadro siguiente, nunca después de dibujar.
  - Canvas en `100lvh`; DPR = mín(devicePixelRatio, tope del tier o del monitor).
- **Contexto WebGL**: si se pierde, se libera la escena. Si vuelve, se reconstruye entera; si no vuelve en 3 s, la landing pasa a `data-no3d`.
- **Vistas**: viewport y scissor en píxeles de dispositivo, con cada borde redondeado por separado, y clear por vista.
- **Monitor de FPS propio** con histéresis: baja DPR → materiales → efectos y sube en el orden inverso, sin tocar la geometría.
  - Los niveles de material inferiores se crean al arrancar y se precompilan en un momento ocioso. Cuesta memoria y una compilación extra, no tiempo durante el scroll.
- **`compileAsync`** antes de revelar cada etapa.
- **Actualizaciones de three**: cada una se valida contra este ciclo de vida con los scripts de QA de [[Landing_Motor3D]].

## Relacionado
[[ADR_16_Motor_3D_Landing]] · [[Landing_Motor3D]] · [[Bitacora_refactor-m0b-engine-without-r3f]] · [[Ramas_Git]]
