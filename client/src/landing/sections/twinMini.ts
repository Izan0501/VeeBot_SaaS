// Miniatura de la cabeza del Digital Twin para el medallón del cartel (`TwinTag`). Dibuja los puntos del modelo real
// (`field/shapes/headModel`, el mismo de la cabeza grande de al lado) en un canvas chico, con los mismos colores por tipo
// de punto y el mismo comportamiento: gira hacia el mouse, los ojos lo siguen, parpadea, las cejas suben al "pensar" y
// la boca se abre al hablar. No asigna nada por cuadro: los puntos se arman una vez y se recorren en un solo bucle.
//
// Es un avatar abstracto, como el grande: no representa a nadie.

import { PALETTE } from '../field/config';
import { makeHeadPoints } from '../field/shapes/headModel';

/** Cantidad de puntos del modelo para la miniatura: con menos se pierde el pelo; con más, los rasgos se empastan. */
const N = 520;
/** Color de la paleta de cada tipo de punto, por candidato (igual que `HCOL` de la cabeza grande). */
const HCOL: readonly (readonly number[])[] = [
  [0, 0, 3, 2, 3, 1, 0, 1, 3, 1, 0],
  [1, 1, 3, 1, 3, 3, 1, 0, 0, 1, 1],
];
/** Opacidad y tamaño por tipo de punto (igual que la cabeza grande). */
const HA = [1, 1.7, 1.6, 1.35, 2.4, 1.6, 0.85, 2.4, 1.9, 1.7, 1.45];
const HS = [1.08, 1.2, 1.3, 1.12, 1.5, 1.35, 0.95, 1.5, 1.3, 1.25, 1.15];
const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);

interface Pt {
  x: number;
  y: number;
  z: number;
  t: number;
  e: number;
  lt: number;
  bl: number;
  /** Distancia al centro de la cabeza (0–1): el orden en que aparecen los puntos al entrar. */
  d: number;
}

function rng(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

let cache: Pt[][] | null = null;
function data(): Pt[][] {
  if (cache) return cache;
  cache = [0, 1].map((cand) => {
    const rnd = rng(7 + cand * 1013 + N);
    return makeHeadPoints(cand, N, rnd)
      .filter((p) => p[1]! > -1.2) // el cuello y los hombros quedan fuera del círculo
      .map((p) => ({ x: p[0]!, y: p[1]!, z: p[2]!, t: p[3]!, e: p[4]!, lt: p[5]!, bl: p[6]!, d: Math.min(1, Math.hypot(p[0]!, p[1]!) / 1.25) }));
  });
  return cache;
}

export interface MiniState {
  /** Candidato mostrado y el anterior, y cuánto falta del cruce de uno al otro (0 → 1). */
  cand: number;
  prev: number;
  mix: number;
  yaw: number;
  pitch: number;
  /** Mirada (−1…1): hacia dónde van las pupilas. */
  gx: number;
  gy: number;
  think: number;
  speak: number;
  blink: number;
  /** Entrada: 0 = vacío, 1 = completo. */
  intro: number;
  dark: boolean;
}

export const miniState = (cand: number): MiniState => ({ cand, prev: cand, mix: 1, yaw: 0, pitch: 0, gx: 0, gy: 0, think: 0, speak: 0, blink: 0, intro: 1, dark: false });

/** Dibuja la cabeza en un canvas cuadrado de `size` px CSS (el contexto ya viene escalado por el DPR). */
export function drawMini(g: CanvasRenderingContext2D, size: number, s: MiniState, time: number): void {
  g.clearRect(0, 0, size, size);
  const pal = s.dark ? PALETTE.dark : PALETTE.light;
  const R = size / 2;
  const pop = s.intro < 1 ? 0.8 + 0.2 * (1 - Math.pow(1 - s.intro, 3)) : 1;
  const SC = size * 0.375 * pop;
  const cx = R;
  const cy = R + size * 0.045;
  const cyw = Math.cos(s.yaw);
  const sy = Math.sin(s.yaw);
  const cp = Math.cos(s.pitch);
  const sp = Math.sin(s.pitch);
  const k = size / 40;
  const e = s.mix * s.mix * (3 - 2 * s.mix);
  const passes: [number, number][] = s.mix < 1 ? [[s.prev, 1 - e], [s.cand, e]] : [[s.cand, 1]];
  for (const [cand, w] of passes) {
    if (w <= 0.01) continue;
    const col = HCOL[cand]!;
    for (const p of data()[cand]!) {
      // entrada: los puntos aparecen del centro hacia afuera
      const ia = s.intro < 1 ? clamp((s.intro * 1.6 - p.d * 0.95) * 3) : 1;
      if (ia <= 0.01) continue;
      let x = p.x;
      let y = p.y;
      const t = p.t;
      if (p.bl < 90) y = p.bl + (y - p.bl) * (1 - s.blink * 0.94);
      if (t === 4) {
        x += s.gx * 0.055;
        y += s.gy * 0.04;
      } else if (t === 2 && p.e === 2) y += s.think * 0.04;
      if (t === 5) {
        const open = s.speak * (0.3 + 0.7 * Math.abs(Math.sin(time * 8.5 + p.x * 1.1))) * (0.75 + 0.25 * Math.sin(time * 2.2));
        y += (p.e === 1 ? -0.07 : p.e === 3 ? -0.032 : 0.012) * open;
      }
      const x1 = x * cyw + p.z * sy;
      const z1 = -x * sy + p.z * cyw;
      const y1 = y * cp - z1 * sp;
      const z2 = y * sp + z1 * cp;
      const f = 1 / (1 - z2 * 0.16);
      let a = 1 + (HA[t]! - 1) * 0.6;
      if (t < 2 || t === 6) a *= 1 + (p.lt - 1) * 0.9;
      else if (t === 3 || t > 8) a *= 1 + (p.lt - 1) * 0.4;
      g.globalAlpha = clamp(a * 0.66, 0.14, 1) * w * ia;
      g.fillStyle = pal[col[t]!]!;
      g.beginPath();
      g.arc(cx + x1 * SC * f, cy - (y1 + 0.1) * SC * f, Math.max(0.34, 0.46 * k * HS[t]!), 0, 6.2832);
      g.fill();
    }
  }
  g.globalAlpha = 1;
}
