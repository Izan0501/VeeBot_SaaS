// Zonas del campo de partículas (ADR-18). Cada sección de la landing se envuelve en `<FieldZone state="…">`; el
// campo las ordena por su posición medida, así que reordenar secciones no toca el campo. Este archivo va en el
// chunk inicial (lo importa `FieldZone`): solo guarda el registro y mide por el layout cacheado.

import { track, type Box } from '../engine/layout';

/** Forma que toma el campo en una zona. Cada módulo de la landing suma las suyas (versus, cabeza, V, robot…). */
export type FieldState = 'chaos' | 'table' | 'orbit' | 'versus' | 'head' | 'mark' | 'calm' | 'robot';

export interface Zone {
  id: string;
  state: FieldState;
  /** Caja viva de la sección (se actualiza en el lugar cuando el layout cambia). */
  box: Box;
  /** Tramo propio del paso a esta forma (por defecto, el de `RAMP`): el pie empieza antes, porque es corto. */
  ramp?: { start: number; span: number };
}

const zones = new Map<string, Zone>();
/** Sube con cada alta o baja: el campo rehace su orden cuando cambia (o cuando cambia el layout). */
let revision = 0;

/** Registra una sección. Devuelve la baja. */
export function registerZone(id: string, el: HTMLElement, state: FieldState, ramp?: { start: number; span: number }): () => void {
  const { box, untrack } = track(`field:${id}`, el);
  zones.set(id, { id, state, box, ramp });
  revision++;
  return () => {
    zones.delete(id);
    untrack();
    revision++;
  };
}

export const zoneRevision = (): number => revision;
export const getZones = (): IterableIterator<Zone> => zones.values();
export const zoneCount = (): number => zones.size;
