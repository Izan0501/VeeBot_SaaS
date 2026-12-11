// Isla del navbar (M9). Dos piezas puras, sin DOM, que usa `LandingNav`:
//   - `createIntent`: de la dirección del scroll al modo del navbar (arriba / visible / escondido).
//   - `createIsland`: tres resortes (ancho, alto, presencia) que dibujan el recorrido de una cápsula pequeña a la
//     píldora del navbar y de vuelta, como la Dynamic Island de iPhone.
// Los resortes viven acá y no en CSS por una razón: si el usuario invierte el scroll a mitad de camino, la isla
// conserva su velocidad y cambia de dirección con inercia; una transición CSS reinicia la curva y se nota el tirón.

import { clamp } from './math';

export type NavMode = 'top' | 'shown' | 'hidden';

/** Scroll (px) desde el que el navbar pasa al estado compacto: el umbral de siempre. */
export const NAV_TOP_Y = 40;
/** Bajada continua (px) desde que apareció el compacto para que se esconda: una segunda vuelta de rueda. */
export const HIDE_RUN = 120;
/** Subida (px) que lo vuelve a mostrar: la mínima. Con puntero fino (rueda, trackpad) alcanza con 2; en táctil el dedo
 *  tiembla y un retroceso de un par de px a mitad de un deslizamiento no es una intención, así que pide algo más. */
export const SHOW_RUN = { fine: 2, coarse: 6 } as const;
/** Segundos que el compacto se queda visible antes de poder esconderse, para que termine de formarse. */
export const DWELL = 0.45;

export interface Intent {
  mode: NavMode;
  /** Desplazamiento del último paso, en px. */
  dy: number;
  /** Hay una bajada que esconderá el navbar apenas venza la espera: el loop tiene que seguir vivo hasta entonces. */
  pending: boolean;
  /** `y` ya acotado a [0, máximo] (así el rebote de iOS no cuenta como subida). `hold`: algo pide que no se esconda. */
  step(y: number, t: number, hold: boolean): NavMode;
  /** Fuerza el modo visible (foco de teclado sobre un navbar escondido). */
  reveal(t: number): void;
}

export function createIntent(y0: number, showRun: number): Intent {
  let last = y0;
  let run = 0;
  let since = 0;
  const s: Intent = {
    mode: y0 > NAV_TOP_Y ? 'shown' : 'top',
    dy: 0,
    pending: false,
    step(y, t, hold) {
      const dy = y - last;
      last = y;
      s.dy = dy;
      s.pending = false;
      // La racha suma mientras el scroll siga en la misma dirección; al invertirse, arranca de cero.
      if (dy !== 0) run = run * dy > 0 ? run + dy : dy;
      if (y <= NAV_TOP_Y) {
        s.mode = 'top';
        run = 0;
        return s.mode;
      }
      if (s.mode === 'top') {
        s.mode = 'shown';
        since = t;
      }
      if (s.mode === 'shown') {
        if (hold) run = Math.min(run, 0);
        else if (run >= HIDE_RUN) {
          if (t - since >= DWELL) {
            s.mode = 'hidden';
            run = 0;
          } else s.pending = true;
        }
      } else if (run <= -showRun) {
        s.mode = 'shown';
        since = t;
        run = 0;
      }
      return s.mode;
    },
    reveal(t) {
      if (s.mode !== 'hidden') return;
      s.mode = 'shown';
      since = t;
      run = 0;
    },
  };
  return s;
}

interface Spring {
  x: number;
  v: number;
  to: number;
  /** Rigidez y amortiguación (masa 1). */
  k: number;
  c: number;
}

const spring = (x: number): Spring => ({ x, v: 0, to: x, k: 1, c: 1 });
const aim = (s: Spring, to: number, k: number, c: number): void => {
  s.to = to;
  s.k = k;
  s.c = c;
};
const settle = (s: Spring): void => {
  s.x = s.to;
  s.v = 0;
};

/** Euler semi-implícito en subpasos de 1/240 s (estable con las rigideces de acá aunque el cuadro sea largo). Devuelve si sigue en movimiento. */
function advance(s: Spring, dt: number): boolean {
  const n = Math.max(1, Math.ceil(dt * 240));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    s.v += (-s.k * (s.x - s.to) - s.c * s.v) * h;
    s.x += s.v * h;
  }
  if (Math.abs(s.x - s.to) < 0.0006 && Math.abs(s.v) < 0.006) {
    settle(s);
    return false;
  }
  return true;
}

/** Cuánto se achata el alto por la velocidad con que se ensancha (volumen aparente constante), como máximo. */
const SQUASH = 0.07;

export interface IslandValues {
  /** Avance del ancho: 0 = cápsula, 1 = píldora completa (puede pasarse un poco: rebote). */
  gx: number;
  /** Avance del alto, ya con el achatamiento. */
  gy: number;
  /** Presencia: 0 = replegada en el borde de arriba, 1 = en su lugar (puede pasarse un poco). */
  gs: number;
  /** `gx` acotado a [0, 1]: lo que recorre el contenido al aparecer. */
  gp: number;
}

export interface Island {
  values: IslandValues;
  /** Algún resorte o espera sigue activo: el loop tiene que seguir vivo. */
  busy: boolean;
  /** Quedó escondida del todo y en reposo. */
  hidden: boolean;
  /** Pasó de escondido a arriba sin animar: el navbar grande vuelve de golpe y la píldora no debe aparecer ni un cuadro. */
  snapped: boolean;
  go(mode: NavMode, prev: NavMode, t: number): void;
  step(dt: number, t: number): boolean;
}

export function createIsland(mode0: NavMode, instant: boolean): Island {
  const v0 = mode0 === 'hidden' ? 0 : 1;
  const gx = spring(v0);
  const gy = spring(v0);
  const gs = spring(v0);
  let queue: { at: number; fn: () => void }[] = [];
  const values: IslandValues = { gx: v0, gy: v0, gs: v0, gp: v0 };
  const isl: Island = { values, busy: false, hidden: mode0 === 'hidden', snapped: false, go, step };

  const later = (at: number, t: number, fn: () => void): void => {
    if (at <= t) fn();
    else queue.push({ at, fn });
  };
  const flush = (): void => {
    for (const q of queue) q.fn();
    queue = [];
    settle(gx);
    settle(gy);
    settle(gs);
  };

  function go(mode: NavMode, prev: NavMode, t: number): void {
    queue = [];
    isl.snapped = false;
    if (mode === 'hidden') {
      // Repliegue: primero el cuerpo vuelve a ser cápsula (casi sin rebote) y después la cápsula se mete en el borde.
      aim(gx, 0, 200, 27);
      aim(gy, 0, 240, 30);
      later(t + 0.22, t, () => aim(gs, 0, 320, 36));
    } else if (prev === 'hidden') {
      if (mode === 'top') {
        // El navbar grande reemplaza a la isla de un golpe: nada que animar, y que no quede un fantasma de la píldora.
        aim(gx, 1, 1, 1);
        aim(gy, 1, 1, 1);
        aim(gs, 1, 1, 1);
        settle(gx);
        settle(gy);
        settle(gs);
        isl.snapped = true;
      } else {
        // Despliegue: la cápsula asoma con rebote, el ancho arranca un instante después y rebota un poco más que el alto.
        const wait = gs.x > 0.5 ? 0 : 0.07;
        aim(gs, 1, 460, 25);
        later(t + wait, t, () => aim(gx, 1, 250, 21));
        later(t + wait + 0.035, t, () => aim(gy, 1, 300, 27));
      }
    }
    if (instant) flush();
  }

  function step(dt: number, t: number): boolean {
    if (queue.length) {
      const due = queue.filter((q) => q.at <= t);
      if (due.length) {
        queue = queue.filter((q) => q.at > t);
        for (const q of due) q.fn();
      }
    }
    const a = advance(gx, dt);
    const b = advance(gy, dt);
    const c = advance(gs, dt);
    values.gx = gx.x;
    values.gs = Math.max(0, gs.x);
    values.gp = clamp(gx.x);
    // Al ensancharse rápido el alto cede un poco; al replegarse, se estira. Sin velocidad, no hay efecto.
    values.gy = gy.x - clamp(gx.v * 0.011, -SQUASH, SQUASH);
    isl.busy = a || b || c || queue.length > 0;
    isl.hidden = !isl.busy && gs.to === 0 && gs.x === 0;
    return isl.busy;
  }

  return isl;
}
