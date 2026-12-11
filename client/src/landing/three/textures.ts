// Texturas procedurales del prototipo: sombra de contacto y rejilla de parlantes.

import { CanvasTexture, SRGBColorSpace } from 'three';

/** Degradado radial de la sombra de contacto (`shadowPlane`). `res` 0 → 32 px, una imagen fija mínima. */
export function shadowTexture(res: number): CanvasTexture {
  const size = res || 32;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  if (x) {
    const h = size / 2;
    const gr = x.createRadialGradient(h, h, size * 0.07, h, h, h);
    gr.addColorStop(0, 'rgba(7,24,31,1)');
    gr.addColorStop(0.55, 'rgba(7,24,31,.42)');
    gr.addColorStop(1, 'rgba(7,24,31,0)');
    x.fillStyle = gr;
    x.fillRect(0, 0, size, size);
  }
  return new CanvasTexture(c);
}

/** Rejilla de parlantes de la Mac (`grill`). */
export function grillTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 512;
  const x = c.getContext('2d');
  if (x) {
    x.fillStyle = '#74797c';
    x.fillRect(0, 0, 64, 512);
    x.fillStyle = '#16191b';
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 46; j++) {
        x.beginPath();
        x.arc(6 + i * 10.4 + (j % 2 ? 5 : 0), 6 + j * 11, 1.7, 0, 7);
        x.fill();
      }
    }
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
