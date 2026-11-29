// Línea de tiempo de la ingesta que muestra el iPhone del hero (prototipo: `ingest()` de engine3d.js, que a su
// vez reproduce ImportData.jsx: 5 % → 20 % → un salto por CV → 100 % → toast → candidatos).
//
// El prototipo evaluaba el estado en cada cuadro. Acá son eventos discretos con temporizadores: el estado solo
// cambia en ~20 instantes por vuelta, y lo continuo (scroll interno, barra) son transiciones CSS. Así no hace
// falta un loop por cuadro para la pantalla, ni siquiera sin WebGL. Se pausa fuera de pantalla y con la
// pestaña oculta. Con reduced-motion, `?poster=1` o `__veebot.freeze(t)` queda congelada.

import { debugState } from '../engine/debug';
import { scroll } from '../engine/scrollStore';

export const LOOP = 18.5;
/** El prototipo arranca la línea 1.2 s después de montar, durante la entrada del teléfono. */
const START_DELAY = 1.2;
/** Instante fijo con movimiento reducido o en modo póster: pantalla de candidatos. */
export const STILL_T = 13;

export type IngestScreen = 'import' | 'candidates';
export type ScrollLeg = 'none' | 'queue' | 'cands';

export interface IngestState {
  screen: IngestScreen;
  drag: boolean;
  files: 0 | 1 | 2 | 3;
  up: boolean;
  press: boolean;
  tap: boolean;
  toast: boolean;
  /** Porcentaje de la barra de análisis. */
  prog: number;
  /** Tramo de scroll interno, fracción recorrida (0–1) y segundos que le quedan. */
  leg: ScrollLeg;
  frac: number;
  remaining: number;
}

const seg = (t: number, a: number, b: number): number => Math.min(1, Math.max(0, (t - a) / (b - a)));
const LEG_QUEUE: [number, number] = [3, 4.1];
const LEG_CANDS: [number, number] = [12.2, 17.2];

/** Estado de la pantalla en el instante `t` (0 ≤ t < LOOP). Valores literales del prototipo. */
export function ingestState(t: number): IngestState {
  const candidates = t >= 10.1;
  const leg: ScrollLeg = candidates ? (t >= LEG_CANDS[0] ? 'cands' : 'none') : t >= LEG_QUEUE[0] ? 'queue' : 'none';
  const range = leg === 'queue' ? LEG_QUEUE : LEG_CANDS;
  return {
    screen: candidates ? 'candidates' : 'import',
    drag: t > 1.5 && t < 3,
    files: t < 3.05 ? 0 : t < 3.25 ? 1 : t < 3.45 ? 2 : 3,
    up: t >= 4.75 && !candidates,
    press: t >= 4.5 && t < 4.75,
    tap: t >= 4.2 && t < 4.85,
    toast: t >= 10.1 && t < 12.3,
    prog: t < 5.3 ? 5 : t < 6.5 ? 20 : t < 7.7 ? 47 : t < 8.9 ? 73 : 100,
    leg,
    frac: leg === 'none' ? 0 : seg(t, range[0], range[1]),
    remaining: leg === 'none' ? 0 : Math.max(0, range[1] - t),
  };
}

/**
 * Instantes en que cambia algo. Incluye 0.9 y 2.86, el tramo en que las hojas de CV vuelan hacia el teléfono
 * (las mueve el motor 3D, que se despierta con estos cambios).
 */
const EVENTS = [0, 0.9, 1.5, 2.86, 3, 3.05, 3.25, 3.45, 4.1, 4.2, 4.5, 4.75, 4.85, 5.3, 6.5, 7.7, 8.9, 10.1, 12.2, 12.3, 17.2];
export const SHEETS_WINDOW: [number, number] = [0.9, 2.86];

export interface IngestSnapshot {
  t: number;
  state: IngestState;
  /** `true` si avanza sola: los cambios se animan con transiciones; `false` si está congelada o se reanudó. */
  live: boolean;
}

class IngestTimeline {
  private listeners = new Set<() => void>();
  /** Segundos de línea acumulados al último arranque o pausa (puede ser negativo: la demora inicial). */
  private base = -START_DELAY;
  private startedAt = 0;
  private running = false;
  private visible = false;
  private timer = 0;
  private snap: IngestSnapshot = { t: 0, state: ingestState(0), live: false };
  private io: IntersectionObserver | null = null;
  private users = 0;

  private frozenAt(): number | null {
    if (debugState.freeze !== null) return ((debugState.freeze % LOOP) + LOOP) % LOOP;
    if (scroll.reducedMotion || scroll.poster) return STILL_T;
    return null;
  }

  /** Instante actual de la línea (0 ≤ t < LOOP). */
  now(): number {
    const frozen = this.frozenAt();
    if (frozen !== null) return frozen;
    const raw = this.base + (this.running ? (performance.now() - this.startedAt) / 1000 : 0);
    return raw <= 0 ? 0 : raw % LOOP;
  }

  /** `true` mientras las hojas de CV están en vuelo (el motor 3D anima solo en ese tramo). */
  sheetsFlying(): boolean {
    const t = this.now();
    return this.running && t >= SHEETS_WINDOW[0] && t <= SHEETS_WINDOW[1];
  }

  getSnapshot = (): IngestSnapshot => this.snap;

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  /** La pantalla del teléfono se monta: la línea corre mientras esté visible. Devuelve la función de desmontaje. */
  attach(el: Element): () => void {
    this.users++;
    this.io?.disconnect();
    this.io = new IntersectionObserver((entries) => {
      this.visible = entries[entries.length - 1]?.isIntersecting ?? false;
      this.sync();
    });
    this.io.observe(el);
    document.addEventListener('visibilitychange', this.sync);
    this.sync();
    return () => {
      this.users--;
      if (this.users > 0) return;
      this.io?.disconnect();
      this.io = null;
      document.removeEventListener('visibilitychange', this.sync);
      this.visible = false;
      this.sync();
    };
  }

  /** Recalcula si corre o no (visibilidad, congelado) y publica el estado actual. */
  sync = (): void => {
    const shouldRun = this.visible && document.visibilityState === 'visible' && this.frozenAt() === null;
    if (shouldRun && !this.running) {
      this.running = true;
      this.startedAt = performance.now();
      this.publish(false);
      this.schedule();
    } else if (!shouldRun && this.running) {
      this.base += (performance.now() - this.startedAt) / 1000;
      this.running = false;
      window.clearTimeout(this.timer);
      this.publish(false);
    } else if (!this.running) {
      this.publish(false);
    }
  };

  private publish(live: boolean): void {
    const t = this.now();
    this.snap = { t, state: ingestState(t), live };
    this.listeners.forEach((fn) => fn());
  }

  private schedule(): void {
    window.clearTimeout(this.timer);
    if (!this.running) return;
    const t = this.now();
    const next = EVENTS.find((e) => e > t + 1e-3) ?? LOOP;
    // Durante la demora inicial, el primer evento llega cuando la línea empieza a correr.
    const raw = this.base + (performance.now() - this.startedAt) / 1000;
    const wait = raw < 0 ? -raw : next - t;
    this.timer = window.setTimeout(() => {
      this.publish(true);
      this.schedule();
    }, Math.max(0, wait * 1000));
  }
}

export const ingestTimeline = new IngestTimeline();
