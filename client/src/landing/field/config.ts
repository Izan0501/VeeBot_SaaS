// Calidad y paleta del campo de partículas (ADR-18). La cantidad de partículas, el pixel ratio, la mezcla y el
// movimiento ambiente salen del tier del motor 3D; encima de eso, un regulador propio baja lo que se dibuja si el
// costo del campo pasa su presupuesto (ver `FieldEngine`).

import type { Tier } from '../engine/quality';

export interface FieldQuality {
  /** Partículas en pantallas anchas y angostas (< 760 px). */
  count: readonly [number, number];
  /** Tope del pixel ratio del canvas (las partículas miden 1–3 px: no hace falta más). */
  dprCap: number;
  /** Mezcla aditiva en oscuro. Es la más cara en GPUs chicas, por eso solo la usa el tier alto. */
  additive: boolean;
  /** Sin deriva ni resortes: las partículas van directo a su objetivo y se dibuja solo al hacer scroll o resize. */
  still: boolean;
  /** Cuadros por segundo del movimiento ambiente tras 2.5 s sin entradas; la mitad tras 10 s (0 = no hay). */
  idleFps: number;
  /** Rechazo del puntero y líneas de conexión. */
  pointer: boolean;
  /** Presupuesto de CPU por cuadro del campo, en ms: pasarlo de forma sostenida baja la cantidad dibujada. */
  budgetMs: number;
}

export const FIELD_QUALITY: Record<Tier, FieldQuality> = {
  low: { count: [1000, 600], dprCap: 1, additive: false, still: true, idleFps: 0, pointer: false, budgetMs: 2.5 },
  mid: { count: [2600, 1200], dprCap: 1.25, additive: false, still: false, idleFps: 30, pointer: true, budgetMs: 3 },
  high: { count: [4200, 1700], dprCap: 1.5, additive: true, still: false, idleFps: 30, pointer: true, budgetMs: 4 },
};

/** Desde este ancho (px) se usa la cantidad "ancha" y la columna de texto se atenúa; por debajo, no. */
export const MOBILE_W = 760;

/** Colores por grupo (prototipo: LIGHT / DARK): teal, naranja, verde Excel y grafito (claro) o menta (oscuro). */
export const PALETTE = {
  light: ['#0B7A75', '#E8702A', '#107C41', '#3C5661'],
  dark: ['#4FD6BF', '#F6A468', '#5FD09A', '#CFEDEA'],
} as const;

/** Reparto de las partículas por color: acumulado, en orden de dibujo. */
export const COLOR_SPLIT = [0.66, 0.8, 0.9, 1] as const;

/** Paso de una forma a la siguiente: empieza cuando el borde superior de la sección cruza `start` del viewport y dura `span`. */
export const RAMP = { start: 0.9, span: 0.7 } as const;

/** Segundos de entrada (fundido) cuando el campo aparece; en modo quieto es inmediato. */
export const INTRO_S = 0.8;
