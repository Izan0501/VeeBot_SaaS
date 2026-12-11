// Cabeza del candidato del Digital Twin, hecha de partículas (prototipo: la parte de `particles.js` que arma y anima
// la cabeza). Chunk propio del campo: se carga cuando una zona pide la forma `head` (ver `states.ts`).
//
// Una cabeza en 3D (María o Carlos) que mira hacia el mouse, parpadea, mira hacia arriba al "pensar" y mueve la boca
// cuando el gemelo responde; las etiquetas de su CV orbitan alrededor y se encienden cuando la respuesta las usa; lo
// que el CV no dice sale como una etiqueta punteada; y un haz de puntos va del pasaje que respalda la respuesta a la
// frente. El guion lo escribe la escena (`twin.ts`); acá solo se lee.
//
// Presupuestos: nada se asigna por cuadro (arreglos preasignados), el modelo se arma una vez por cantidad de
// partículas y cada punto tiene su propia fila en un `Float32Array`.

import { clamp } from '../../engine/math';
import { twin } from '../twin';
import type { FxEnv, Pair, ShapeFx } from '../states';
import { makeHeadPoints } from './headModel';

/** Color de la paleta de cada tipo de punto (0 piel · 1 contorno · 2 rasgos · 3 pelo raíz · 4 pupila · 5 boca · 6 cuello · 7 detalle cálido · 8 accesorio · 9 pelo punta · 10 pelo medio), por candidato. */
const HCOL: readonly (readonly number[])[] = [
  [0, 0, 3, 2, 3, 1, 0, 1, 3, 1, 0],
  [1, 1, 3, 1, 3, 3, 1, 0, 0, 1, 1],
];
/** Opacidad y tamaño por tipo de punto. */
const HA = [1, 1.7, 1.6, 1.35, 2.4, 1.6, 0.85, 2.4, 1.9, 1.7, 1.45];
const HS = [1.08, 1.2, 1.3, 1.12, 1.5, 1.35, 0.95, 1.5, 1.3, 1.25, 1.15];

const STRIDE = 8;
const TAU = Math.PI * 2;
const MAX_TAGS = 12;
const cl1 = (v: number): number => (v < -1 ? -1 : v > 1 ? 1 : v);

/** Generador determinista (Lehmer), como el del campo. */
function rng(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/**
 * Los puntos de un candidato, en el orden de las partículas. Se mezclan y se ordenan (de forma estable) por color:
 * así los del mismo color quedan juntos y el motor, que recorre las partículas en orden, cambia de estilo unas pocas
 * veces por cuadro en vez de en cada partícula.
 */
function buildHead(cand: number, n: number): Float32Array {
  const rnd = rng(7 + cand * 1013 + n);
  const pts = makeHeadPoints(cand, n, rnd);
  const order = pts.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = order[i]!;
    order[i] = order[j]!;
    order[j] = t;
  }
  const colors = HCOL[cand]!;
  const col = (k: number): number => colors[pts[k]![3]!]!;
  order.sort((a, b) => col(a) - col(b));
  const data = new Float32Array(n * STRIDE);
  for (let i = 0; i < n; i++) {
    const p = pts[order[i]!]!;
    for (let k = 0; k < STRIDE; k++) data[i * STRIDE + k] = p[k]!;
  }
  return data;
}

let N = 0;
let data: [Float32Array, Float32Array] = [new Float32Array(0), new Float32Array(0)];

/** Cabeza en este cuadro: dónde está, hacia dónde mira y cuánto habla o piensa. */
const HV = {
  cand: 0, cx: 0, cy: 0, sc: 1, yaw: 0, pitch: 0, speak: 0, think: 0, blink: 0, t: 0,
  gx: 0, gy: 0, cyw: 1, sy: 0, cp: 1, sp: 0, w: 0,
};
let E: FxEnv = { W: 0, H: 0, dark: false, additive: false, pal: [], grow: 1, mouseOn: false, px: 0, py: 0, font: '' };
let fontStr = '';
let fontFor = '';

/** Posición en pantalla de un punto de la cabeza, ya rotada hacia el mouse: escribe x, y y la profundidad. */
function headXY(x: number, y: number, z: number, out: Float64Array): void {
  const x1 = x * HV.cyw + z * HV.sy;
  const z1 = -x * HV.sy + z * HV.cyw;
  const y1 = y * HV.cp - z1 * HV.sp;
  const z2 = y * HV.sp + z1 * HV.cp;
  const f = 1 / (1 - z2 * 0.16);
  out[0] = HV.cx + x1 * HV.sc * f;
  out[1] = HV.cy - y1 * HV.sc * f;
  out[2] = z2;
}

const tmp = new Float64Array(3);
const fore = new Float64Array(3);

// ── Resplandor detrás de la cabeza: un sprite por tema, pintado una vez ─────────────────────────────────────────
const glows: (HTMLCanvasElement | null)[] = [null, null];
function glowSprite(dark: boolean): HTMLCanvasElement {
  const k = dark ? 1 : 0;
  let c = glows[k];
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  // Radio 1.5 de 1.6 de la mitad del sprite: el borde queda transparente (como el gradiente del prototipo).
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 60);
  grad.addColorStop(0, dark ? 'rgba(79,214,191,1)' : 'rgba(11,122,117,1)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  glows[k] = c;
  return c;
}

// ── Etiquetas del CV ─────────────────────────────────────────────────────────────────────────────────────────────
const TAG = { a: new Float64Array(MAX_TAGS), w: new Map<string, number>(), g: 0, cand: -1 };
const ordI = new Int8Array(MAX_TAGS);
const ordT = new Float64Array(MAX_TAGS);
const ordZ = new Float64Array(MAX_TAGS);

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x - w / 2 + r, y - r);
  ctx.lineTo(x + w / 2 - r, y - r);
  ctx.arc(x + w / 2 - r, y, r, -1.5708, 1.5708);
  ctx.lineTo(x - w / 2 + r, y + r);
  ctx.arc(x - w / 2 + r, y, r, 1.5708, 4.7124);
  ctx.closePath();
}

/** Constelación del CV: las etiquetas giran alrededor de la cabeza; la que usa la respuesta se enciende y se conecta con ella. */
function drawTags(ctx: CanvasRenderingContext2D, time: number, steps: number, hh: number): void {
  const tags = twin.tags;
  const n = Math.min(tags.length, MAX_TAGS);
  if (!n || E.W < 760 || HV.sc < 70) return;
  if (TAG.cand !== HV.cand) {
    TAG.cand = HV.cand;
    TAG.a.fill(0);
  }
  const dark = E.dark;
  const ac = E.pal[HV.cand ? 1 : 0]!;
  const ink = dark ? '#CFEDEA' : '#16323B';
  const bg = dark ? 'rgba(7,24,31,.78)' : 'rgba(255,255,255,.9)';
  const rx = HV.sc;
  const ry = HV.sc * 1.12;
  ctx.font = fontStr;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Primero las del fondo (orden por profundidad, inserción: son pocas).
  for (let i = 0; i < n; i++) {
    const th = time * 0.12 + (i / n) * TAU + (HV.cand ? 0.5 : 0);
    const dz = Math.sin(th);
    let j = i;
    while (j > 0 && ordZ[j - 1]! > dz) {
      ordI[j] = ordI[j - 1]!;
      ordT[j] = ordT[j - 1]!;
      ordZ[j] = ordZ[j - 1]!;
      j--;
    }
    ordI[j] = i;
    ordT[j] = th;
    ordZ[j] = dz;
  }
  headXY(HV.cand ? 0.2 : -0.2, 0.6, 0.7, fore);
  const k = steps ? Math.min(1, 0.14 * steps) : 1;
  for (let o = 0; o < n; o++) {
    const idx = ordI[o]!;
    const th = ordT[o]!;
    const dz = ordZ[o]!;
    const tg = tags[idx]!;
    TAG.a[idx] = TAG.a[idx]! + ((tg.on ? 1 : 0) - TAG.a[idx]!) * k;
    const lit = TAG.a[idx]!;
    const sc = (0.8 + ((0.2 * (dz + 1)) / 2) * 1.1) * (1 + 0.14 * lit);
    const x = HV.cx + Math.cos(th) * rx;
    const y = HV.cy + Math.sin(th) * ry * 0.96 - HV.sc * 0.06;
    let w = TAG.w.get(tg.t);
    if (w === undefined) TAG.w.set(tg.t, (w = ctx.measureText(tg.t).width));
    const pw = (w + 20) * sc;
    const ph = 22 * sc;
    const al = (0.6 + (0.28 * (dz + 1)) / 2 + 0.12 * lit) * hh;
    if (lit > 0.04) {
      // Hilo punteado hacia la frente.
      ctx.fillStyle = ac;
      for (let q = 0; q < 9; q++) {
        const u = (q / 9 + time * 0.5) % 1;
        const mx2 = (x + fore[0]!) / 2;
        const my2 = Math.min(y, fore[1]!) - 30;
        const v2 = 1 - u;
        ctx.globalAlpha = Math.sin(Math.PI * u) * 0.9 * lit * hh;
        ctx.beginPath();
        ctx.arc(v2 * v2 * x + 2 * v2 * u * mx2 + u * u * fore[0]!, v2 * v2 * y + 2 * v2 * u * my2 + u * u * fore[1]!, 1.5, 0, 6.2832);
        ctx.fill();
      }
    }
    ctx.globalAlpha = Math.min(1, al * (dark ? 0.95 : 1));
    pill(ctx, x, y, pw, ph);
    ctx.fillStyle = lit > 0.5 ? ac : bg;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = ac;
    ctx.globalAlpha = Math.min(1, al * (0.5 + 0.5 * lit));
    ctx.stroke();
    ctx.globalAlpha = Math.min(1, al + 0.1);
    ctx.fillStyle = lit > 0.5 ? (dark ? '#04231F' : '#fff') : ink;
    ctx.save();
    ctx.translate(x, y + 0.5);
    ctx.scale(sc, sc);
    ctx.fillText(tg.t, 0, 0);
    ctx.restore();
  }
  // Lo que el CV no dice: una etiqueta punteada que no se une a nada.
  TAG.g += ((twin.ghost ? 1 : 0) - TAG.g) * (steps ? Math.min(1, 0.1 * steps) : 1);
  if (TAG.g > 0.02 && twin.ghost) {
    const gw = ctx.measureText(twin.ghost).width + 26;
    const gx = HV.cx;
    const gy = HV.cy - HV.sc * 1.3 + Math.sin(time * 1.4) * 2.5;
    ctx.globalAlpha = TAG.g * hh;
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1.3;
    pill(ctx, gx, gy, gw, 26);
    ctx.fillStyle = dark ? 'rgba(7,24,31,.82)' : 'rgba(255,255,255,.92)';
    ctx.fill();
    ctx.strokeStyle = dark ? '#F6C177' : '#B45F09';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = dark ? '#F6C177' : '#8A4604';
    ctx.fillText(twin.ghost, gx, gy + 0.5);
  }
}

export const headFx: ShapeFx = {
  spring: 0.05,
  push: 0.88,

  setup(n: number): void {
    if (n === N) return;
    N = n;
    data = [buildHead(0, n), buildHead(1, n)];
  },

  begin(w: number, time: number, steps: number, env: FxEnv): void {
    E = env;
    if (env.font !== fontFor) {
      fontFor = env.font;
      fontStr = `700 11.5px ${env.font}`;
      TAG.w.clear();
    }
    const W = env.W;
    const H = env.H;
    HV.w = w;
    HV.cand = twin.cand ? 1 : 0;
    HV.t = time;
    const r = twin.head;
    // Sin el hueco medido (o demasiado angosto), la cabeza va al centro de la pantalla.
    if (!r || r.w < 40) {
      HV.cx = W * 0.5;
      HV.cy = H * 0.52;
      HV.sc = H * 0.31;
    } else {
      HV.sc = Math.max(40, Math.min(r.h * 0.31, W * 0.19));
      HV.cx = r.x + r.w / 2;
      HV.cy = r.y + r.h * 0.46;
    }
    const mx = env.mouseOn ? env.px : HV.cx;
    const my = env.mouseOn ? env.py : HV.cy;
    const idle = steps ? 1 : 0;
    const ty = cl1((mx - HV.cx) / (W * 0.5)) * 0.5 + Math.sin(time * 0.45) * 0.05 * idle;
    const tp = cl1((my - HV.cy) / (H * 0.5)) * 0.22 + Math.sin(time * 0.37) * 0.025 * idle + Math.sin(time * 6) * 0.014 * HV.speak;
    const k = steps ? Math.min(1, 0.1 * steps) : 1;
    HV.yaw += (ty - HV.yaw) * k;
    HV.pitch += (tp - HV.pitch) * k;
    HV.speak += ((twin.speak ? 1 : 0) - HV.speak) * Math.min(1, 0.15 * (steps || 1));
    HV.think += ((twin.think ? 1 : 0) - HV.think) * Math.min(1, 0.1 * (steps || 1));
    const bt = (time + (HV.cand ? 1.9 : 0)) % 4.7;
    HV.blink = steps && bt < 0.15 ? Math.sin((Math.PI * bt) / 0.15) : 0;
    const px = cl1((mx - HV.cx) / (W * 0.35));
    const py = cl1((my - HV.cy) / (H * 0.35));
    HV.gx = px * (1 - HV.think) + 0.85 * HV.think;
    HV.gy = py * (1 - HV.think) - 0.9 * HV.think;
    HV.cyw = Math.cos(HV.yaw);
    HV.sy = Math.sin(HV.yaw);
    HV.cp = Math.cos(HV.pitch);
    HV.sp = Math.sin(HV.pitch);
    HV.sc *= 1 + Math.sin(time * 1.3) * 0.004;
    HV.cy += Math.sin(time * 0.6) * 3;
  },

  at(i: number, out: Pair): boolean {
    const d = data[HV.cand]!;
    const o = i * STRIDE;
    const x0 = d[o]!;
    let x = x0;
    let y = d[o + 1]!;
    const k = d[o + 3]!;
    const e = d[o + 4]!;
    const bl = d[o + 6]!;
    if (bl < 90) y = bl + (y - bl) * (1 - HV.blink * 0.94); // parpadeo
    if (k === 4) {
      x += HV.gx * 0.055; // la mirada sigue al mouse (o se va arriba al pensar)
      y += HV.gy * 0.04;
    } else if (k === 2 && e === 2) y += HV.think * 0.04; // cejas arriba al pensar
    if (k === 5) {
      // La boca se abre con una sola onda compartida por todos los puntos: con una fase por punto, el labio inferior
      // se desparramaba en una mancha.
      const open = HV.speak * (0.3 + 0.7 * Math.abs(Math.sin(HV.t * 8.5 + x0 * 1.1))) * (0.75 + 0.25 * Math.sin(HV.t * 2.2));
      y += (e === 1 ? -0.07 : e === 3 ? -0.032 : 0.012) * open;
    }
    headXY(x, y, d[o + 2]!, tmp);
    out[0] = tmp[0]!;
    out[1] = tmp[1]!;
    return true;
  },

  style(i: number, time: number, phs: Float32Array, _zs: Float32Array, out: Float64Array): void {
    const d = data[HV.cand]!;
    const o = i * STRIDE;
    const kind = d[o + 3]!;
    const w = HV.w;
    let a = 1 + (HA[kind]! - 1) * w;
    const sz = 1 + (HS[kind]! - 1) * w;
    const lt = d[o + 5]!;
    // La luz da volumen a la piel y, menos, al pelo.
    if (kind < 2 || kind === 6) a *= 1 + (lt - 1) * w * 1.15;
    else if (kind === 3 || kind > 8) a *= 1 + (lt - 1) * w * 0.5;
    if (HV.speak > 0.02) a *= 1 + 0.35 * HV.speak * Math.sin(time * 9 + phs[i]!);
    out[0] = a;
    out[1] = sz;
    out[5] = out[6] = 0;
    out[2] = w > 0.5 ? HCOL[HV.cand]![kind]! : -1;
    const ang = d[o + 7]!;
    if (ang < 90 && w > 0.5) {
      // Mechones y cejas: trazo corto en la dirección del pelo (gira con la cabeza).
      out[3] = Math.atan2(-Math.sin(ang) * HV.cp, Math.cos(ang) * HV.cyw);
      out[4] = HV.sc * 0.045 * clamp((w - 0.5) * 2.4);
    } else out[3] = NaN;
  },

  glow(ctx: CanvasRenderingContext2D, w: number): void {
    // Resplandor suave detrás de la cabeza: le da presencia sin tapar los puntos.
    const s = HV.sc * 3.2;
    ctx.globalAlpha = 0.12 * w;
    ctx.drawImage(glowSprite(E.dark), HV.cx - s / 2, HV.cy - s / 2, s, s);
    ctx.globalAlpha = 1;
  },

  overlay(ctx: CanvasRenderingContext2D, w: number, time: number, steps: number): void {
    ctx.globalCompositeOperation = 'source-over';
    drawTags(ctx, time, steps, w);
    ctx.globalCompositeOperation = E.additive ? 'lighter' : 'source-over';
    if (!steps) return;
    const pal = E.pal;
    // Ondas al hablar.
    if (HV.speak > 0.03) {
      ctx.strokeStyle = pal[HV.cand ? 1 : 0]!;
      ctx.lineWidth = 1.2;
      for (let wv = 0; wv < 2; wv++) {
        const ph = (time * 0.7 + wv * 0.5) % 1;
        ctx.globalAlpha = (1 - ph) * 0.2 * HV.speak * w;
        ctx.beginPath();
        ctx.ellipse(HV.cx, HV.cy - HV.sc * 0.05, HV.sc * (0.95 + ph * 0.5), HV.sc * (1.12 + ph * 0.5), 0, 0, 6.2832);
        ctx.stroke();
      }
    }
    // Haz de puntos desde el pasaje del CV hasta la frente.
    const pass = twin.pass;
    if (twin.beam && pass) {
      headXY(HV.cand ? 0.2 : -0.2, 0.55, 0.7, tmp);
      const x0 = pass.x + 6;
      const y0 = pass.y;
      const cx2 = (x0 + tmp[0]!) / 2;
      const cy2 = Math.min(y0, tmp[1]!) - 70;
      ctx.fillStyle = pal[3]!;
      for (let d = 0; d < 26; d++) {
        const u = (d / 26 + time * 0.42) % 1;
        const q = 1 - u;
        ctx.globalAlpha = Math.sin(Math.PI * u) * 0.95 * w;
        ctx.beginPath();
        ctx.arc(q * q * x0 + 2 * q * u * cx2 + u * u * tmp[0]!, q * q * y0 + 2 * q * u * cy2 + u * u * tmp[1]!, 1.6 + Math.sin(Math.PI * u) * 1.4, 0, 6.2832);
        ctx.fill();
      }
    }
  },
};
