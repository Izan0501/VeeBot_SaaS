// Formas base del prototipo (rr, slab), parametrizadas por segmentos para escalar por tier.

import { ExtrudeGeometry, Shape, ShapeGeometry } from 'three';

/** Rectángulo redondeado centrado en el origen. */
export function rr(w: number, h: number, r: number): Shape {
  const s = new Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

export interface Segments {
  curve: number;
  bevel: number;
}

/** Placa extruida con bisel, centrada en Z (idéntica a `slab` del prototipo con curveSegments 28). */
export function slab(w: number, h: number, r: number, d: number, bevel = 0, bevelSegments = 5, seg: Segments = { curve: 28, bevel: 8 }): ExtrudeGeometry {
  // Los segmentos de bisel de cada pieza escalan con el tier tomando 8 (marco del iPhone) como referencia.
  const bs = Math.max(1, Math.round((bevelSegments * seg.bevel) / 8));
  const g = new ExtrudeGeometry(rr(w - bevel * 2, h - bevel * 2, Math.max(0.001, r - bevel)), {
    depth: Math.max(0.001, d - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: bs,
    curveSegments: seg.curve,
  });
  g.translate(0, 0, -(d - bevel * 2) / 2);
  return g;
}

/** Placa plana (sin espesor) acostada en XZ, como `plane()` del prototipo. */
export function flatRounded(w: number, d: number, r: number, curve: number): ShapeGeometry {
  const g = new ShapeGeometry(rr(w, d, r), Math.min(16, curve));
  g.rotateX(-Math.PI / 2);
  return g;
}
