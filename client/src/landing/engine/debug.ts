// Herramientas de QA. `window.__veebot` existe en desarrollo o con `?debug=1` (para medir en hardware real
// sobre un build de producción). `?tier=` y `?poster=1` funcionan siempre.

import { driverStats } from './FrameDriver';
import { layoutStats } from './layout';
import { slotStats } from './stageSlots';

export interface DebugState {
  /** Tiempo congelado de las líneas de tiempo (segundos), o null. */
  freeze: number | null;
  /** Progreso forzado por etapa (0–1). */
  progress: Record<string, number | undefined>;
}

export const debugState: DebugState = { freeze: null, progress: {} };

type InfoProvider = () => Record<string, unknown>;

/** Métricas de módulos que no son el motor 3D (el campo de partículas): se suman a `info()` mientras estén montados. */
const extras = new Map<string, () => unknown>();

export function setDebugSection(name: string, provider: (() => unknown) | null): void {
  if (provider) extras.set(name, provider);
  else extras.delete(name);
}

/** Lo que se puede consultar aun sin motor 3D montado: sirve para comprobar que el desmontaje no deja nada vivo. */
const baseInfo = (): Record<string, unknown> => ({
  engines: (window as unknown as { __vbEngines?: Set<unknown> }).__vbEngines?.size ?? 0,
  canvases: document.querySelectorAll('.vb-canvas canvas').length,
  fieldCanvases: document.querySelectorAll('canvas.vb-field').length,
  ...Object.fromEntries([...extras].map(([name, provider]) => [name, provider()])),
  driver: driverStats(),
  layout: layoutStats(),
  slots: slotStats(),
  lastDispose,
});

/** Lo que quedó en GPU al desmontar el último motor, antes de soltar el contexto: debería ser todo 0. */
let lastDispose: Record<string, number> | null = null;

export function setLastDispose(record: Record<string, number>): void {
  lastDispose = record;
}

let info: InfoProvider = baseInfo;
let hooks: { loseContext?: (restoreAfterMs?: number) => void; adapt?: (step: -1 | 1) => void } = {};

/** El motor registra sus métricas mientras está montado. */
export function setDebugInfo(provider: InfoProvider): void {
  info = () => ({ ...baseInfo(), ...provider() });
}

/** Al desmontar el motor: solo quedan las métricas base. */
export function resetDebugInfo(): void {
  info = baseInfo;
  hooks = {};
}

export function setDebugHooks(next: typeof hooks): void {
  hooks = next;
}

export const debugEnabled = (): boolean => import.meta.env.DEV || new URLSearchParams(location.search).get('debug') === '1';

export function installDebug(onChange: () => void): void {
  if (!debugEnabled()) return;
  const api = {
    freeze(t: number | null) {
      debugState.freeze = t;
      onChange();
    },
    setProgress(stage: string, p: number | null) {
      debugState.progress[stage] = p ?? undefined;
      onChange();
    },
    info: () => info(),
    /** Simula la pérdida del contexto WebGL; con `restoreAfterMs` lo restaura después de ese tiempo. */
    loseContext: (restoreAfterMs?: number) => hooks.loseContext?.(restoreAfterMs),
    /** Fuerza un paso del ajuste de calidad (-1 baja, 1 sube), sin esperar al monitor de FPS. */
    adapt: (step: -1 | 1) => hooks.adapt?.(step),
  };
  (window as unknown as { __veebot: typeof api }).__veebot = api;
}
