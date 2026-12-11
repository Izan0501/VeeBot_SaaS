// Ranuras de etapa del lado DOM (chunk inicial, sin three): cada sección registra dónde va su vista 3D.
// El chunk 3D crea la escena de cada ranura cuando llega. La visibilidad sale de IntersectionObserver.

import { track, type Box } from './layout';
import { requestRender, wake } from './FrameDriver';

export interface StageSlotOptions {
  id: string;
  /** Contenedor de la etapa (`.st`): su caja define la vista. */
  el: HTMLElement;
  /** Capa de pantallas proyectadas (`.st-dom`), con `perspective`. */
  dom: HTMLElement;
  /** Contenedor *pinned* si la etapa es sticky dentro de él. */
  pin?: HTMLElement;
  /** Contenedor `position: sticky` (primer hijo de `pin`) que envuelve a la etapa. */
  sticky?: HTMLElement;
  fov: number;
  /** Progreso fijo para `?poster=1`. */
  posterProgress?: number;
}

export interface StageSlot extends StageSlotOptions {
  box: Box;
  pinBox?: Box;
  /** En pantalla. */
  visible: boolean;
  /** Dentro del margen de precarga (~150 %): se crea la escena y se compila. */
  near: boolean;
}

const slots = new Map<string, StageSlot>();
const listeners = new Set<() => void>();
const notify = (): void => listeners.forEach((l) => l());

let visibleIO: IntersectionObserver | null = null;
let nearIO: IntersectionObserver | null = null;

function observers(): { visible: IntersectionObserver; near: IntersectionObserver } {
  const find = (el: Element) => [...slots.values()].find((s) => s.el === el);
  visibleIO ??= new IntersectionObserver((entries) => {
    for (const e of entries) {
      const s = find(e.target);
      if (s) s.visible = e.isIntersecting;
    }
    requestRender();
  });
  nearIO ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const s = find(e.target);
        if (s && s.near !== e.isIntersecting) {
          s.near = e.isIntersecting;
          notify();
        }
      }
      wake();
    },
    { rootMargin: '150% 0px' },
  );
  return { visible: visibleIO, near: nearIO };
}

export function registerStage(opts: StageSlotOptions): () => void {
  const main = track(`stage:${opts.id}`, opts.el, opts.sticky);
  const pin = opts.pin ? track(`pin:${opts.id}`, opts.pin) : null;
  const slot: StageSlot = { ...opts, box: main.box, pinBox: pin?.box, visible: false, near: false };
  slots.set(opts.id, slot);
  const io = observers();
  io.visible.observe(opts.el);
  io.near.observe(opts.el);
  notify();
  return () => {
    io.visible.unobserve(opts.el);
    io.near.unobserve(opts.el);
    main.untrack();
    pin?.untrack();
    slots.delete(opts.id);
    // Sin etapas registradas (la landing se desmontó), los observers se desconectan del todo.
    if (slots.size === 0) {
      visibleIO?.disconnect();
      nearIO?.disconnect();
      visibleIO = nearIO = null;
    }
    notify();
  };
}

export const getSlots = (): StageSlot[] => [...slots.values()];

/** Para QA: etapas registradas y si los IntersectionObserver siguen vivos. */
export const slotStats = (): { slots: number; observing: boolean } => ({ slots: slots.size, observing: visibleIO !== null });

export function subscribeSlots(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
