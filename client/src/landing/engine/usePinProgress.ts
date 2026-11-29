// Progreso de un tramo fijo (pinned) que se anima solo con CSS, sin etapa 3D (prototipo: `pinP` + suavizado
// de engine3d.js). La caja del contenedor se mide con el layout cacheado (resize, ResizeObserver, fuentes),
// nunca dentro del loop; la fase `write` del driver suaviza el progreso y llama a `apply` solo si cambió.
// Con `?poster=1` el progreso queda fijo en `posterProgress`.

import { useEffect, useRef, type RefObject } from 'react';
import { addTask } from './FrameDriver';
import { track } from './layout';
import { dampFactor, pinProgress } from './math';
import { scroll } from './scrollStore';

const SETTLE = 0.0004;

/** `key`: nombre estable del tramo en el layout cacheado (único en la página). */
export function usePinProgress(key: string, pin: RefObject<HTMLElement | null>, apply: (p: number) => void, posterProgress: number): void {
  const applyRef = useRef(apply);
  useEffect(() => {
    applyRef.current = apply;
  });

  useEffect(() => {
    const el = pin.current;
    if (!el) return;
    const { box, untrack } = track(`pin:${key}`, el);
    let p = -1;
    const off = addTask('write', (frame) => {
      if (box.height === 0) return false;
      const target = scroll.poster ? posterProgress : pinProgress(box.top - scroll.y, box.height, scroll.vh);
      const next = p < 0 || scroll.poster ? target : p + (target - p) * dampFactor(frame.dt);
      const settled = Math.abs(target - next) <= SETTLE ? target : next;
      if (settled !== p) {
        p = settled;
        applyRef.current(p);
      }
      return settled !== target;
    });
    return () => {
      off();
      untrack();
    };
  }, [key, pin, posterProgress]);
}
