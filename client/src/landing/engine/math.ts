// Funciones puras del prototipo engine3d (docs/prototype-engine3d/engine3d.js), portadas literalmente.

export const clamp = (v: number, a = 0, b = 1): number => Math.min(b, Math.max(a, v));

/** Progreso de `p` dentro del tramo [a, b], acotado a [0, 1]. */
export const seg = (p: number, a: number, b: number): number => clamp((p - a) / (b - a));

/** Smoothstep. */
export const sm = (t: number): number => t * t * (3 - 2 * t);

/** Ease-out cúbico. */
export const eo = (t: number): number => 1 - Math.pow(1 - t, 3);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const rad = (deg: number): number => (deg * Math.PI) / 180;

/** Factor de suavizado del prototipo: `k = 1 − e^(−dt·11)`. */
export const dampFactor = (dt: number, rate = 11): number => 1 - Math.exp(-dt * rate);

/**
 * Progreso de una sección *pinned*, como `pinP` del prototipo, pero desde offsets cacheados:
 * `top` es la posición del contenedor relativa al viewport (offset absoluto − scrollY).
 * Si el contenedor no es más alto que el viewport, usa el progreso de cruce de pantalla.
 */
export function pinProgress(top: number, height: number, vh: number): number {
  const span = height - vh;
  return span > 40 ? clamp(-top / span) : clamp((vh - top) / (vh + height));
}

/** Distancia de cámara para encuadrar un objeto de `objW × objH`, como `Stage.fit` del prototipo. */
export function fitDistance(fovDeg: number, aspect: number, objW: number, objH: number, margin = 1.08): number {
  const t = Math.tan(rad(fovDeg) / 2);
  return Math.max(objH / (2 * t), objW / (2 * t * (aspect || 1))) * margin;
}

/** Perspectiva CSS equivalente a una cámara de `fovDeg` sobre un viewport de `heightPx`. */
export const cssPerspective = (heightPx: number, fovDeg: number): number => heightPx / 2 / Math.tan(rad(fovDeg) / 2);
