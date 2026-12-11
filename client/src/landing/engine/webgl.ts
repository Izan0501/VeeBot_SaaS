// Comprobación de WebGL antes de montar el canvas. Si no hay, la landing queda en modo `data-no3d`
// (pantallas reales sin el cuerpo 3D), igual que el prototipo.

/**
 * Contexto de prueba: sirve para saber si hay WebGL y para que detect-gpu lea la GPU sin crear otro.
 * Quien lo pide debe liberarlo con `releaseProbe`: el único contexto vivo de la página es el del canvas.
 */
export function probeWebGL(): WebGLRenderingContext | null {
  try {
    const c = document.createElement('canvas');
    return (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
  } catch {
    return null;
  }
}

export function releaseProbe(gl: WebGLRenderingContext | null): void {
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
}

export function setNo3d(on: boolean): void {
  if (on) document.documentElement.dataset.no3d = '';
  else delete document.documentElement.dataset.no3d;
}
