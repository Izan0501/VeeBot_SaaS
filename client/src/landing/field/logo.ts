// Hueco del robot en el pie: el pie registra el elemento donde van las partículas y la forma `robot` lee su caja. Va en
// el chunk inicial (lo importa el pie); solo guarda la caja medida por el layout cacheado.

import { track, type Box } from '../engine/layout';

export const logo: { box: Box | null } = { box: null };

/** Registra el hueco del robot. Devuelve la baja. */
export function registerLogo(el: HTMLElement): () => void {
  const { box, untrack } = track('field:logo', el);
  logo.box = box;
  return () => {
    logo.box = null;
    untrack();
  };
}
