// Medición cacheada: las lecturas de layout ocurren solo al montar, al cambiar de tamaño, cuando cargan
// las fuentes o cuando se invalida (tema, idioma). Dentro del loop solo se hace aritmética con scrollY.

import { scroll } from './scrollStore';

export interface Box {
  /** Offset absoluto en el documento (no cambia con el scroll). */
  top: number;
  left: number;
  width: number;
  height: number;
  /** Solo si el elemento vive dentro de un contenedor sticky: su distancia al borde superior de ese contenedor. */
  offsetY?: number;
  /** Alto del contenedor sticky. */
  containerH?: number;
}

interface Entry {
  el: HTMLElement;
  box: Box;
  container?: HTMLElement;
}

const entries = new Map<string, Entry>();
let dirty = true;
/** Sube en cada medición: quien guarda algo derivado de las cajas (el campo de partículas) sabe cuándo rehacerlo. */
let version = 0;
let ro: ResizeObserver | null = null;

function observer(): ResizeObserver {
  if (!ro) {
    ro = new ResizeObserver(() => {
      dirty = true;
    });
    ro.observe(document.documentElement);
  }
  return ro;
}

/**
 * Registra un elemento para medir. Devuelve la caja viva (se actualiza en el lugar) y la baja.
 * `container`: el contenedor `position: sticky` que lo envuelve, si lo hay.
 */
export function track(key: string, el: HTMLElement, container?: HTMLElement): { box: Box; untrack: () => void } {
  const box: Box = { top: 0, left: 0, width: 0, height: 0 };
  entries.set(key, { el, box, container });
  observer().observe(el);
  dirty = true;
  return {
    box,
    untrack: () => {
      ro?.unobserve(el);
      entries.delete(key);
      // Sin elementos registrados (la landing se desmontó), el observer se desconecta del todo.
      if (entries.size === 0 && ro) {
        ro.disconnect();
        ro = null;
      }
    },
  };
}

export const getBox = (key: string): Box | undefined => entries.get(key)?.box;

/** Marca todo para volver a medir en el próximo cuadro (tema, idioma, fuentes). */
export function invalidateLayout(): void {
  dirty = true;
}

export const layoutDirty = (): boolean => dirty;
export const layoutVersion = (): number => version;

/** Para QA: elementos medidos y si el ResizeObserver sigue vivo. */
export const layoutStats = (): { tracked: number; observing: boolean } => ({ tracked: entries.size, observing: ro !== null });

/**
 * Mide todo lo registrado. Solo la llama FrameDriver, al principio del cuadro y antes de cualquier
 * escritura, y solo si algo cambió: así nunca hay un reflow forzado entre escrituras.
 */
export function flushLayout(): boolean {
  if (!dirty) return false;
  dirty = false;
  version++;
  const sy = window.scrollY;
  const sx = window.scrollX;
  for (const { el, box, container } of entries.values()) {
    const r = el.getBoundingClientRect();
    box.top = r.top + sy;
    box.left = r.left + sx;
    box.width = r.width;
    box.height = r.height;
    if (container) {
      const c = container.getBoundingClientRect();
      box.offsetY = r.top - c.top;
      box.containerH = c.height;
    }
  }
  return true;
}

/** Rectángulo en viewport de una caja que se desplaza con la página. */
export function viewportRect(box: Box, y = scroll.y): { x: number; y: number; w: number; h: number } {
  return { x: box.left, y: box.top - y, w: box.width, h: box.height };
}

/**
 * Rectángulo en viewport de una etapa que vive dentro de un contenedor `position: sticky; top: 0`,
 * primer hijo de su contenedor *pinned* (`pin`): reproduce lo que haría el navegador sin preguntarle.
 * La etapa puede estar desplazada dentro del sticky (grilla, padding): `box.offsetY` lo mide el layout.
 */
export function stickyRect(pin: Box, box: Box, y = scroll.y): { x: number; y: number; w: number; h: number } {
  const containerH = box.containerH ?? box.height;
  const top = pin.top - y;
  const bottom = top + pin.height;
  const stuck = Math.min(Math.max(top, 0), bottom - containerH);
  return { x: box.left, y: stuck + (box.offsetY ?? 0), w: box.width, h: box.height };
}

if (typeof document !== 'undefined' && 'fonts' in document) {
  void document.fonts.ready.then(invalidateLayout);
}
