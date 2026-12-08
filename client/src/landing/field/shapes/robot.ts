// Robot de VeeBot (el del favicon) hecho de partículas, para el hueco del pie (prototipo: `LOGO_RLE`, `logoSamples` y
// el estado 7 de `particles.js`). Chunk propio del campo: se carga cuando una zona pide la forma `robot`.
//
// La silueta viaja incrustada como una grilla de 96 × 99 celdas (cada letra con su cantidad de repeticiones; las
// filas, separadas por comas) para no depender de leer píxeles de la imagen:
//   _ vacío · o contorno · t cuerpo · n naranja · p violeta · e ojos y sonrisa · d pantalla oscura
// Las partículas se reparten según el peso de cada celda (el contorno y los ojos llevan más). El robot respira y sus
// ojos siguen al mouse; una de cada doce partículas queda flotando alrededor.

import { clamp } from '../../engine/math';
import { scroll } from '../../engine/scrollStore';
import { logo } from '../logo';
import type { FxEnv, Pair, ShapeFx } from '../states';

const LOGO_RLE =
  '_17o4_54o4_17,_16o6_52o6_16,_15o2t4o2_51o2t2do2_15,_15o2t4o2_50o2t4o2_15,_15o2t4o2_50o2t4o2_15,_15o2t4o2_51o2t2do2_15,_16o2t2o2_52o2d3o2_15,_16o2to2_54o2do2_16,_17o3_13o31_12o3_17,_18o2_10o36_10o3_17,_18o2_8o5t15n10d2t3do4_8o3_17,_18o2_7o3t8n20tdt5do3_7o3_17,_18o2_6o2t10n20tdt7do2_6o3_17,_17o3_5o2t11n20tdt8do2_5o3_17,_17o3_4o2t13n19tdt9do2_4o3_17,_17o3_3o2t14n19tdt10do2_3o3_17,_17o3_3o2t16n17d2t10do2_3o3_17,_18o2_2o2t11dt17d8t10do2_2o3_17,_18o2_2o2t9d5t12d14t7d2o2_o2_18,_18o5t8d13t3d18t7d2o4_18,_18o4dt7d36t6d3o3_18,_18o2d3t6d6t4d28t5d5o2_17,_17o2d4t6d5t6d27t5d6o2_16,_16o2t3d2t5d5t3e3t2d14t2e2t2d6t6d2t2d2o2_15,_15o2tn2td2t5d5te6t2d12te6d6t6d2n3do2_15,_15o2no2td2t5d5te7td12te6td5t6d2n3to2_15,_15o6d2t5d5te7td11t2e7d5t6d2n3tdo2_14,_14o4_2o2dt5d5te7td11t2e7d5t6d2n4do2_14,_14o4_2o2dt5d5te7td12te6td6t4d3n4do2_14,_14o4_2o2dt5d5te6t2d12te6td13n3tdo2_14,_14o4_2o2dt5d6t2e3t2d14t2e2t2d14n3tdo2_14,_14o4_o2d2t5d7t4d17t3d9p4d3pn2tdo2_14,_5o6_3o2to3d3t5d40p4d3pn2tdo2_3o6_5,_5o6_3o2tnopd3t5d40p4d3p2nto2_4o7_4,_5o2t2o2_4o2tnpd3t5d14td9td15p4d3pn2to2_4o2t3o2_4,_5o2t2o2_4o2dtpd3t5d13te2td6tetd14p4d3pntdo2_4o2t3o2_4,_5o2t2o2_4o2d6t5d13t2e3tdt2e3td14p4d7o2_4o2t3o2_4,_5o2to3_5o4d3t6d14te8d15p2d2pd4o4_5o3to2_5,_6o3_8o4d2t6d16te3t2d16p2d2pd3o4_8o3_6,_6o3_11o2dt7d36p3dp2d2o2_11o2_7,_6o3_12o2dt7d34p6d2o2_12o3_6,_7o2_13o2t8d32p7do2_13o2_7,_7o3_12o2dt9d28p3dp4d2o2_12o3_7,_7o9_7o2dt9d2t13p8d3pd5p2tdo2_7o9_7,_8o10_5o2d2t8d2t12p3t3p3d3pd4p2d3o2_5o10_8,_10o9_5o3dt4dt2d2t15d4p2d3pd2p3d3o2_5o9_10,_o4_11o4_5o3d2t5d2t12p9d3p4d3o3_5o4_12o2_2,o6_11o4_6o3d3t2d2t16p5d3pd4o4_5o4_11o6,o2n3o11_3o3_6o5d29o6_6o4_4o10n2o2,o2n4o11_2o4_7o6d25o5_7o4_2o11n4o2,o2n3o13_3o3_9o4dtd21o2_10o4_2o13n3o2,o2n2o2_9o4_3o3_11o2t10d11o2_10o4_2o4_9o2n2o2,o5_11o4_2o3_10o2dt10d11o2_9o4_2o4_11o2po2,_2o3_12o3_3o13d24o13_3o3_13o3_,_2o2_13o7do10d26o9d2o7_13o2_2,_2o2_11o3d2o3d4t9d2t9dt9d2t10d4o3d2o3_11o2_2,_2o2_10o3t5d2tdtn8t2dt9dt9d2n9td5t4do4_9o2_2,_2o2_9o2t7d2td2tn8td2t8dt8d2tn9d2t2d2n5tdo3_8o2_2,_2o2_8o2t7d2t3d2n8t2d2t7d2t6d3n9td2t2d2tn6d2o2_7o2_2,_2o2_7o2t8d2t3d2tn9d2t9dt5d2tn8td2t3d3n7do2_7o2_2,_2o2_6o2dt8d2t4d3t3d2tn2td7t3d8n2td9t4d2n7tdo2_6o2_2,_2o2_6o2t9d2t4d2t2n3tdn3tdt8dt4d2n3tdn4td2t5d2n8d2o2_5o2_2,_2o3_5o2t9d2t5d2tn3tdn3td2t4d4t3d2tn3tdn4td2t5d2n2tn5tdo2_5o2_2,_2o4_3o2t6dt3d2t5d2tn3tdn4tdt11d2n4tdn3td2t6d2ntd2n5do2_4o3_2,_3o4_o2dt5d3td3t6d2tn2tdn3t2d2t9d3tn3tdn2td3t5d3td4tn3d2o2_o4_3,_4o5d2t4d8t7d6t4d3t9d14t6d9n3d3o5_4,_5o5dt4d8t7d2t3dtn3td3t7d4tn3tdt2d2t7d8tn3d2o5_5,_9o2t5d3td3t8d2ntdn4t3d2t5d3t2n4tdntd2t7d3t2d2tn4do2_9,_9o2dt5d2td3t8d2t2dn4t3d2t5d2t3n4tdnd2t8d3ntdtn4tdo2_9,_10o2t8d3t9d4n4t2ntd2t3d3n2tn4td4t4d2t2d3pt6nd2o2_9,_10o2dt7d3t4dt4d4n4t2n2d3t2d2tn2dn4td3t4d8p5tntdo2_10,_10o2d2t6d3t10d3n4t2n2td2td3n3dn4td3t4dt4d3ptp4td2o2_10,_11o2dt6d3t5dt4d3n4t2n3d5tn3dn4td2t5dt3pd3pt2p2td2o2_11,_12o2d2t4d3t5dt5d2tn3t2n3td4n3t3n3d3t5dt3pd3ptp2d3o2_12,_13o3d3td9t3d32t3d8t2d4o3_12,_14o5d4t4d2t3dt2d2t3d2t2n2td2n2t3dt3d3td2t3d2t2pd5o5_14,_16o5d2t4d2t3dt2d3n2t2n5dn6dtnd3t2d2t3d2p3d3o6_15,_19o3dt4d2t3dt3d2tnt2n12dt2d3t2d2t3d2p3d2o3_19,_21o2dt3d2t3dt3d3t3n5tn5tdtd3t3d2t2d3p2d2o2_21,_22o2t3d2t3dt4d3t2n5dn5td4t4d2t2d3p2do2_22,_22o2dt2d7t3d4tn5dtn4td4tp2td7pd2o2_22,_23o2dt2d5t5d3tn5dtnp2ntd3tp4d6p2d2o2_22,_23o2d2t2d3t7d3nt2n2dtnp2t2d3p5d5p2d2o2_23,_24o2d2td2t8d3tn4dtnp2ntd2tp7d2p2d2o2_24,_25o2dtd2t4d26p3d2pd2o2_25,_26o2d3t4d26p3d5o2_25,_26o2d3t4d4t2d2tp8d3pd6p2d4o2_26,_27o3d2t2d5t2d3p7td2p2d6p2d3o2_27,_28o3d3td4t3d3p6d3p2d5pd3o3_28,_30o3d4t5d3tp4d3p6d5o3_29,_31o3d3t6d3p3td3p6d3o3_31,_33o3d4t3d3p3d3p5d3o4_32,_34o5d8ptd8o5_34,_36o6d12o6_36,_39o18_39,_42o12_42,_96,_96,_96';

/** Clases de celda: color, opacidad y tamaño de la partícula y peso al repartirlas. */
const LCLS = [
  null,
  { c: '#CFEDEA', a: 0.88, s: 1.55, w: 2.3 }, // 1 contorno
  { c: '#4FD6BF', a: 0.8, s: 1.7, w: 1 }, // 2 cuerpo
  { c: '#F6A468', a: 0.92, s: 1.85, w: 1.3 }, // 3 naranja
  { c: '#A58BEA', a: 0.88, s: 1.75, w: 1.3 }, // 4 violeta
  { c: '#9AF4FF', a: 1, s: 2.35, w: 3.8 }, // 5 ojos y sonrisa
  { c: '#3A8C93', a: 0.46, s: 1.3, w: 0.2 }, // 6 pantalla
] as const;
const KEY: Record<string, number> = { o: 1, t: 2, n: 3, p: 4, e: 5, d: 6 };
const PALETTE: string[] = ['#fff', ...LCLS.slice(1).map((l) => l!.c)];
const cl1 = (v: number): number => (v < -1 ? -1 : v > 1 ? 1 : v);

/** Generador determinista (Lehmer), como el del campo. */
function rng(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// La grilla se decodifica una sola vez.
let cellX: Uint8Array | null = null;
let cellY: Uint8Array | null = null;
let cellK: Uint8Array | null = null;
let cum: Float64Array | null = null;
const gridW = 96;
let gridH = 99;
let total = 0;

function decode(): void {
  if (cum) return;
  const rows = LOGO_RLE.split(',');
  const xs: number[] = [];
  const ys: number[] = [];
  const ks: number[] = [];
  const cs: number[] = [];
  rows.forEach((line, y) => {
    let x = 0;
    for (const m of line.matchAll(/([_otnpedc])(\d*)/g)) {
      const len = m[2] ? +m[2] : 1;
      const k = KEY[m[1]!] ?? 0;
      for (let j = 0; j < len; j++, x++) {
        if (!k) continue;
        total += LCLS[k]!.w;
        cs.push(total);
        xs.push(x);
        ys.push(y);
        ks.push(k);
      }
    }
  });
  gridH = rows.length;
  cellX = Uint8Array.from(xs);
  cellY = Uint8Array.from(ys);
  cellK = Uint8Array.from(ks);
  cum = Float64Array.from(cs);
}

/** Posición (0–1) y clase de cada partícula, ordenadas por clase para que el motor cambie de color pocas veces por cuadro. */
let N = 0;
let U = new Float32Array(0);
let V = new Float32Array(0);
let K = new Uint8Array(0);
/** 1 = flota alrededor en vez de formar parte del robot. */
let FLOAT = new Uint8Array(0);
/** Dónde flota cada una, como fracción de la pantalla (en el prototipo, un punto cualquiera: no sigue la forma de calma). */
let FX = new Float32Array(0);
let FY = new Float32Array(0);
/** Con pocas partículas (móvil, tier bajo) los puntos crecen hasta 1,5× para que la silueta siga leyéndose; con las de escritorio (4200) valen 1. */
let DENS = 1;

function sample(rnd: () => number): [number, number, number] {
  const r = rnd() * total;
  let lo = 0;
  let hi = cum!.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum![mid]! < r) lo = mid + 1;
    else hi = mid;
  }
  return [(cellX![lo]! + rnd()) / gridW, (cellY![lo]! + rnd()) / gridH, cellK![lo]!];
}

// Marco del hueco, en px del viewport, y animación del cuadro.
const FL = { x: 0, y: 0, w: 300, h: 309 };
let on = false;
let weight = 0;
let tNow = 0;
let vw = 1;
let vh = 1;
let eyeX = 0;
let eyeY = 0;
let breath = 0;
let glowSpr: HTMLCanvasElement | null = null;

function glowSprite(): HTMLCanvasElement {
  if (glowSpr) return glowSpr;
  glowSpr = document.createElement('canvas');
  glowSpr.width = glowSpr.height = 128;
  const g = glowSpr.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 60);
  grad.addColorStop(0, 'rgba(79,214,191,1)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return glowSpr;
}

export const robotFx: ShapeFx = {
  spring: 0.035,
  push: 0.45,
  palette: PALETTE,

  setup(n: number): void {
    // La imagen del robot cede su lugar a las partículas solo mientras la forma está activa (footer.css).
    document.documentElement.dataset.robot = '';
    if (n === N) return;
    decode();
    N = n;
    DENS = Math.min(1.5, Math.max(1, Math.sqrt(3200 / n)));
    const rnd = rng(23 + n);
    const nLogo = n - Math.ceil(n / 12);
    const pts: { u: number; v: number; k: number; f: number; fx: number; fy: number }[] = [];
    for (let i = 0; i < nLogo; i++) {
      const [u, v, k] = sample(rnd);
      pts.push({ u, v, k, f: 0, fx: 0, fy: 0 });
    }
    // Las que flotan toman la clase de un punto cualquiera del robot: así los colores quedan en tramos.
    for (let i = nLogo; i < n; i++) pts.push({ u: 0, v: 0, k: sample(rnd)[2], f: 1, fx: rnd(), fy: rnd() });
    for (let i = pts.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = pts[i]!;
      pts[i] = pts[j]!;
      pts[j] = t;
    }
    pts.sort((a, b) => a.k - b.k);
    U = new Float32Array(n);
    V = new Float32Array(n);
    K = new Uint8Array(n);
    FLOAT = new Uint8Array(n);
    FX = new Float32Array(n);
    FY = new Float32Array(n);
    pts.forEach((p, i) => {
      U[i] = p.u;
      V[i] = p.v;
      K[i] = p.k;
      FLOAT[i] = p.f;
      FX[i] = p.fx;
      FY[i] = p.fy;
    });
  },

  dispose(): void {
    delete document.documentElement.dataset.robot;
  },

  begin(w: number, time: number, _steps: number, env: FxEnv): void {
    const b = logo.box;
    on = !!b && b.width >= 60;
    weight = on ? w : 0;
    if (!on || !b) return;
    tNow = time;
    vw = env.W;
    vh = env.H;
    // El hueco está en el pie: su posición en pantalla sale de la caja medida y del scroll, sin leer el DOM.
    FL.x = b.left;
    FL.y = b.top - scroll.y;
    FL.w = b.width;
    FL.h = b.height;
    // El robot respira y sus ojos siguen al mouse.
    const mx = env.mouseOn ? env.px : FL.x + FL.w / 2;
    const my = env.mouseOn ? env.py : FL.y + FL.h / 2;
    breath = Math.sin(time * 0.8) * FL.h * 0.012;
    eyeX = cl1((mx - FL.x - FL.w / 2) / (env.W * 0.5)) * FL.w * 0.02;
    eyeY = cl1((my - FL.y - FL.h / 2) / (env.H * 0.5)) * FL.h * 0.012;
  },

  at(i: number, out: Pair): boolean {
    if (!on) return false;
    const ph = i * 2.399963;
    if (FLOAT[i] === 1) {
      // Flota por toda la pantalla con una deriva lenta (la mitad de rápida que el campo en calma).
      const z = 0.35 + 0.65 * ((i * 0.618034) % 1);
      out[0] = FX[i]! * vw + Math.sin(tNow * 0.175 + ph) * 22 * z;
      out[1] = FY[i]! * vh + Math.cos(tNow * 0.14 + ph * 1.7) * 18 * z;
      return true;
    }
    const eyes = K[i] === 5;
    out[0] = FL.x + U[i]! * FL.w + (eyes ? eyeX : 0) + Math.sin(tNow * 1.1 + ph) * 0.7;
    out[1] = FL.y + V[i]! * FL.h + breath + (eyes ? eyeY : 0) + Math.cos(tNow * 0.9 + ph) * 0.7;
    return true;
  },

  style(i: number, time: number, phs: Float32Array, zs: Float32Array, out: Float64Array): void {
    out[3] = NaN;
    out[4] = 0;
    const w = weight;
    if (w <= 0.001) {
      out[0] = out[1] = 1;
      out[2] = -1;
      out[5] = out[6] = 0;
      return;
    }
    const k = K[i]!;
    out[2] = w > 0.35 ? 10 + k : -1;
    if (FLOAT[i] === 1) {
      out[0] = 1 - 0.55 * w;
      out[1] = 1;
      out[5] = out[6] = 0;
      return;
    }
    // La partícula del robot pasa de su aspecto de fondo al de su celda: más opaca, más grande y con un leve pulso.
    const lc = LCLS[k]!;
    out[0] = 1 - w;
    out[1] = 1 - w;
    out[5] = lc.a * w * (0.9 + 0.1 * Math.sin(time * 2.2 + phs[i]!));
    out[6] = lc.s * w * DENS * (0.84 + zs[i]! * 0.2);
  },

  glow(ctx: CanvasRenderingContext2D, w: number): void {
    if (!on) return;
    // Resplandor del robot (más suave que el de la cabeza: el fondo del pie ya es oscuro).
    const cx = FL.x + FL.w / 2;
    const cy = FL.y + FL.h * 0.42;
    const s = FL.w * 1.6;
    ctx.globalAlpha = 0.16 * clamp(w);
    ctx.drawImage(glowSprite(), cx - s / 2, cy - s / 2, s, s);
    ctx.globalAlpha = 1;
  },

  overlay(): void {},
};
