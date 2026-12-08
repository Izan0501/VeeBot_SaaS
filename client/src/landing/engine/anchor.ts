// Desplazamiento a una sección de la landing desde un enlace `#id` (pie, botones): por Lenis si está activo, dejando
// debajo del navbar el margen de siempre. Si la sección todavía no existe (llega en un chunk diferido), no hace nada y
// el navegador sigue el ancla por su cuenta.

import { scrollToY } from './FrameDriver';

/** Alto del navbar: el desplazamiento a una sección deja ese margen arriba. */
export const NAV_OFFSET = 80;

export function goToSection(e: { preventDefault(): void }, id: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  e.preventDefault();
  scrollToY(Math.max(0, el.getBoundingClientRect().top + window.scrollY - NAV_OFFSET));
}
