// Formas del campo de partículas. Cada forma sabe sembrar los parámetros de una partícula (al armar y al cambiar el
// tamaño de la pantalla) y dónde debe estar en un instante. Todo escribe en búferes: nada se asigna por cuadro.
// Los módulos siguientes suman las suyas (versus, cabeza del Digital Twin, la V de la misión, el robot del pie).

import type { FieldState } from './zones';

export type Rnd = () => number;
/** Partículas seguidas que comparten lado en las formas con `sides`: lado de `i` = `(i >> 4) & 1`. */
export const SIDE_BLOCK_BITS = 4;
export interface View {
  W: number;
  H: number;
  mobile: boolean;
}
/** Posición de salida: un typed array (x, y) para no asignar un objeto numérico por escritura. */
export type Pair = Float64Array;

/** Lo que el motor le cuenta a una forma con efectos propios en cada cuadro. Un solo objeto, reutilizado. */
export interface FxEnv {
  W: number;
  H: number;
  dark: boolean;
  additive: boolean;
  pal: readonly string[];
  /** Tamaño de los puntos en tema claro (1.18) u oscuro (1). */
  grow: number;
  /** Mouse presente (nunca en modo quieto ni en el tier bajo) y su posición. */
  mouseOn: boolean;
  px: number;
  py: number;
  /** Tipografía de la landing, para los textos que la forma dibuja sobre el canvas. */
  font: string;
}

/**
 * Forma con comportamiento propio (la cabeza del Digital Twin): su código y sus datos viajan en un chunk aparte y se
 * cargan cuando hay una zona que la pide. Todos los métodos de cada cuadro escriben en búferes: nada se asigna.
 */
export interface ShapeFx {
  /** Cuánto se tensan los resortes (por unidad de peso) y cuánto se apaga el rechazo del puntero mientras la forma está. */
  readonly spring: number;
  readonly push: number;
  /** Colores propios de la forma: el índice de paleta `10 + k` del estilo es `palette[k]`. */
  readonly palette?: readonly string[];
  /** Cantidad de partículas: se llama al cargar y cada vez que cambia. */
  setup(n: number): void;
  /** Al desmontar el campo: suelta lo que la forma dejó fuera (atributos del documento). */
  dispose?(): void;
  /** Una vez por cuadro, con el peso de la forma (0–1) y `steps` = 0 en modo quieto. */
  begin(w: number, time: number, steps: number, env: FxEnv): void;
  /** Posición objetivo de la partícula `i`; devuelve `false` si esa partícula no es de la forma (usa la `fallback`). */
  at(i: number, out: Pair): boolean | void;
  /**
   * Ajuste de la partícula `i`, en `out`: [alfa ×, tamaño ×, color de la paleta (−1 = el de su grupo; 10 + k = el
   * `palette[k]` de la forma), ángulo del trazo (NaN = es un punto), mitad de su largo, alfa +, tamaño +]. El alfa y
   * el tamaño finales son `base × factor + suma`. `phs` y `zs` son la fase y la profundidad de cada partícula.
   */
  style(i: number, time: number, phs: Float32Array, zs: Float32Array, out: Float64Array): void;
  /** Resplandor detrás de las partículas (con el peso de la forma). */
  glow(ctx: CanvasRenderingContext2D, w: number): void;
  /** Encima de las partículas: etiquetas, ondas, haz. */
  overlay(ctx: CanvasRenderingContext2D, w: number, time: number, steps: number): void;
}

export interface StateDef {
  /** Intensidad general de la forma (prototipo: ALPHA). */
  alpha: number;
  /** Intensidad detrás de la columna de texto de la izquierda (prototipo: QUIET). */
  quiet: number;
  /**
   * Los colores salen del lado de cada partícula (bloques de `SIDE_BLOCK`: izquierda teal, derecha naranja) en vez
   * de su grupo. Los bloques se alternan para que el regulador, que recorta el final de cada grupo, no desbalancee.
   */
  sides?: boolean;
  /** Efectos propios de la forma, una vez cargados (ver `load`). */
  fx?: ShapeFx;
  /** Carga el chunk con `fx`. Mientras no esté (o si falla, o hay pocas partículas) la zona usa `fallback`. */
  load?: () => Promise<ShapeFx>;
  /** Cantidad mínima de partículas para que la forma se reconozca. */
  minN?: number;
  fallback?: FieldState;
  /** Estado de la carga y para cuántas partículas se preparó (lo maneja el motor). */
  requested?: boolean;
  setupN?: number;
  /** Escribe en `out[o]` y `out[o + 1]` los dos parámetros de la partícula `i`. */
  seed(i: number, rnd: Rnd, v: View, out: Float32Array, o: number): void;
  /**
   * Posición objetivo de la partícula `i` en `time`, a partir de sus parámetros (`par`, 2 por partícula), su
   * profundidad (`zs`) y su fase (`phs`). Recibe arreglos e índice y no números: pasar dobles a una función que no
   * se inlinea asigna un objeto por argumento y por llamada, miles de veces por cuadro.
   */
  at(par: Float32Array, i: number, zs: Float32Array, phs: Float32Array, time: number, v: View, out: Pair): void;
}

/** Columnas de la tabla (inicio y ancho, en fracción del ancho): coinciden con las de la hoja de Excel de Data. */
const COLS = [[0.06, 0.15], [0.24, 0.18], [0.45, 0.07], [0.55, 0.17], [0.75, 0.18]] as const;
const ROWS = 14;

/** Caos: los datos de los CVs flotan sueltos por toda la pantalla (hero). */
const chaos: StateDef = {
  alpha: 1,
  quiet: 0.2,
  seed(_i, rnd, v, out, o) {
    out[o] = rnd() * v.W;
    out[o + 1] = rnd() * v.H;
  },
  at(par, i, zs, phs, time, _v, out) {
    const z = zs[i]!;
    const ph = phs[i]!;
    out[0] = par[i * 2]! + Math.sin(time * 0.35 + ph) * 22 * z;
    out[1] = par[i * 2 + 1]! + Math.cos(time * 0.28 + ph * 1.7) * 18 * z;
  },
};

/** Tabla: cada partícula ocupa una celda de una hoja (Data). */
const table: StateDef = {
  alpha: 0.92,
  quiet: 0.3,
  seed(i, rnd, v, out, o) {
    const col = i % COLS.length;
    const row = Math.floor(rnd() * ROWS);
    const c = COLS[col] ?? COLS[0];
    const fill = col === 2 ? 0.8 : 0.45 + ((row * 7 + col * 3) % 5) / 9;
    out[o] = v.W * (c[0] + rnd() * c[1] * fill);
    out[o + 1] = v.H * (0.12 + row * 0.058) + (rnd() - 0.5) * 4;
  },
  at(par, i, _zs, _phs, _time, _v, out) {
    out[0] = par[i * 2]!;
    out[1] = par[i * 2 + 1]!;
  },
};

/** Órbita: tres anillos que giran alrededor de la MacBook (Métricas). `a` es el ángulo; `b`, el radio relativo. */
const orbit: StateDef = {
  alpha: 0.8,
  quiet: 1,
  seed(i, rnd, _v, out, o) {
    out[o] = rnd() * Math.PI * 2;
    out[o + 1] = 1 + (i % 3) * 0.17 + (rnd() - 0.5) * 0.05;
  },
  at(par, i, _zs, _phs, time, v, out) {
    const b = par[i * 2 + 1]!;
    const ang = par[i * 2]! + time * 0.08 * (b > 1.12 ? -1 : 1);
    out[0] = v.W * 0.5 + Math.cos(ang) * v.W * 0.34 * b;
    out[1] = v.H * 0.54 + Math.sin(ang) * v.H * 0.34 * b;
  },
};

/**
 * Versus: dos grupos (uno por candidato) que giran a los lados del teléfono del comparador, y un puente de puntos
 * entre ellos. `a` es el ángulo y `b` el radio relativo; en los puntos del puente `a` es x y `b` es y, en píxeles
 * (`b > 2` los distingue: un radio relativo nunca pasa de 1).
 */
const versus: StateDef = {
  alpha: 0.85,
  quiet: 1,
  sides: true,
  seed(_i, rnd, v, out, o) {
    if (rnd() < 0.07) {
      out[o] = v.W * (0.3 + rnd() * 0.4);
      out[o + 1] = v.H * (0.47 + rnd() * 0.06);
    } else {
      out[o] = rnd() * Math.PI * 2;
      out[o + 1] = Math.sqrt(rnd());
    }
  },
  at(par, i, _zs, phs, time, v, out) {
    const a = par[i * 2]!;
    const b = par[i * 2 + 1]!;
    if (b > 2) {
      out[0] = a;
      out[1] = b + Math.sin(time + phs[i]!) * 5;
      return;
    }
    const right = (i >> SIDE_BLOCK_BITS) & 1;
    const ang = a + time * (right ? -0.16 : 0.16);
    const r = b * Math.min(v.W * 0.15, v.H * 0.34);
    out[0] = v.W * (right ? 0.84 : 0.16) + Math.cos(ang) * r;
    out[1] = v.H * 0.5 + Math.sin(ang) * r;
  },
};

/** Marca: la "V" de VeeBot, a la derecha del texto de la misión (en pantallas angostas, a todo el ancho). `a` es x e `b` es y. */
const mark: StateDef = {
  alpha: 0.95,
  quiet: 0.2,
  seed(i, rnd, v, out, o) {
    const arm = i % 2;
    const t = rnd();
    const wob = (rnd() - 0.5) * v.W * (v.mobile ? 0.05 : 0.03);
    const x0 = v.mobile ? (arm ? 0.88 - t * 0.38 : 0.12 + t * 0.38) : arm ? 0.93 - t * 0.13 : 0.67 + t * 0.13;
    out[o] = v.W * x0 + wob;
    out[o + 1] = v.H * (0.15 + t * 0.46) + (rnd() - 0.5) * 14;
  },
  at(par, i, _zs, _phs, _time, _v, out) {
    out[0] = par[i * 2]!;
    out[1] = par[i * 2 + 1]!;
  },
};

/** Calma: la deriva del caos a la mitad de velocidad y bastante más tenue (precios y preguntas frecuentes). */
const calm: StateDef = {
  alpha: 0.46,
  quiet: 1,
  seed: chaos.seed,
  at(par, i, zs, phs, time, _v, out) {
    const z = zs[i]!;
    const ph = phs[i]!;
    out[0] = par[i * 2]! + Math.sin(time * 0.175 + ph) * 22 * z;
    out[1] = par[i * 2 + 1]! + Math.cos(time * 0.14 + ph * 1.7) * 18 * z;
  },
};

/**
 * Cabeza del candidato (Digital Twin): se arma en 3D y mira al mouse. Hasta que su chunk llega, o si no hay
 * partículas suficientes (tier bajo, pantallas angostas de un tier medio), la zona se ve como el caos del hero.
 */
const head: StateDef = {
  alpha: 1,
  quiet: 1,
  minN: 1500,
  fallback: 'chaos',
  seed: chaos.seed,
  at(par, i, zs, phs, time, v, out) {
    if (head.fx) head.fx.at(i, out);
    else chaos.at(par, i, zs, phs, time, v, out);
  },
  load: () => import('./shapes/head').then((m) => m.headFx),
};

/**
 * Robot de VeeBot (el del favicon) hecho de partículas, en el hueco del pie. Una de cada doce queda flotando alrededor.
 * Sin partículas suficientes, o hasta que llega su chunk, la zona usa la calma (y la imagen del robot se queda a la vista).
 */
const robot: StateDef = {
  alpha: 1,
  quiet: 1,
  minN: 900,
  fallback: 'calm',
  seed: chaos.seed,
  at(par, i, zs, phs, time, v, out) {
    if (!robot.fx || robot.fx.at(i, out) === false) calm.at(par, i, zs, phs, time, v, out);
  },
  load: () => import('./shapes/robot').then((m) => m.robotFx),
};

export const STATES: Record<FieldState, StateDef> = { chaos, table, orbit, versus, head, mark, calm, robot };

/** Sube cada vez que llega el chunk de una forma: el motor rehace su orden de zonas. */
export const shapes = { rev: 0 };
