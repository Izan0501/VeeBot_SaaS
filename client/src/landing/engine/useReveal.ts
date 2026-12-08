// Aparición de los bloques `.rv` al entrar en pantalla (prototipo: IntersectionObserver que agrega `.in`).
// Marca el contenedor con `.rvk` recién cuando el observer existe: sin JS, o con `?poster=1`, todo se ve.

import { useEffect, type RefObject } from 'react';
import { scroll } from './scrollStore';

export function useReveal(root: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = root.current;
    if (!el || scroll.poster || !('IntersectionObserver' in window)) return;
    el.classList.add('rvk');
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    el.querySelectorAll('.rv').forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, [root]);
}
