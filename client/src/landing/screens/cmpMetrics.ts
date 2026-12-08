// Contrato entre DashCompare (que mide y registra sus elementos al montar, al cargar las fuentes y al cambiar de
// idioma) y el controlador 3D del comparador (que solo escribe en cada cuadro): el loop nunca mide ni busca en el DOM.

/** Alto del contenedor fijo del comparador, en pantallas de scroll (prototipo: `.cmp-pin`). */
export const CMP_PIN_VH = 4;
/** Progreso del tramo que muestra `?poster=1` (prototipo: `posterP`). */
export const CMP_POSTER = 0.8;

export interface CmpDom {
  /** Raíz del dashboard: recibe `data-cmp` (etapa de la comparación) y `data-press`. */
  dash: HTMLElement;
  /** Contenido que se desplaza dentro de la pantalla del teléfono. */
  scrollIn: HTMLElement;
}

export const cmpMetrics: {
  /** Desplazamiento (px del dashboard) que deja a la vista los selectores, y el máximo con los resultados abiertos. */
  y0: number;
  y1: number;
  /** Sube con cada medición: el controlador vuelve a escribir la pantalla. */
  version: number;
  dom: CmpDom | null;
} = { y0: 0, y1: 0, version: 0, dom: null };
