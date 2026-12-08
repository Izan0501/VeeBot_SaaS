// Estado mutable del recorrido, fuera de React: lo escribe FrameDriver y lo leen las líneas de tiempo.

export interface ScrollState {
  /** Scroll actual (Lenis o nativo), en px. */
  y: number;
  /** Viewport, en px. `vh` solo cambia con el ancho o con saltos > 120 px (barra de URL en móvil). */
  vw: number;
  vh: number;
  /** Tiempo del cuadro y delta acotado, en segundos. */
  time: number;
  dt: number;
  /** Puntero normalizado a [-1, 1] (`x`, `y`) y en píxeles del viewport (`cx`, `cy`). `on`: hay un mouse sobre la página. */
  pointer: { x: number; y: number; cx: number; cy: number; on: boolean };
  reducedMotion: boolean;
  /** `?poster=1`: cuadros deterministas para capturas. */
  poster: boolean;
}

export const scroll: ScrollState = {
  y: 0,
  vw: typeof window === 'undefined' ? 1440 : window.innerWidth,
  vh: typeof window === 'undefined' ? 900 : window.innerHeight,
  time: 0,
  dt: 0,
  pointer: { x: 0, y: 0, cx: 0, cy: 0, on: false },
  reducedMotion: typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  poster: typeof window !== 'undefined' && new URLSearchParams(location.search).get('poster') === '1',
};

/** Igual que `measureVH` del prototipo: ignora los saltos chicos del viewport móvil. Devuelve si cambió. */
export function updateViewport(): boolean {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (w !== scroll.vw || Math.abs(h - scroll.vh) > 120) {
    scroll.vw = w;
    scroll.vh = h;
    document.documentElement.style.setProperty('--vh', String(h));
    return true;
  }
  return false;
}

// `--vh` existe desde antes del primer render: el hero y las etapas lo usan para su alto, y si apareciera
// recién al arrancar el driver (en un efecto) el layout podría saltar.
if (typeof window !== 'undefined') document.documentElement.style.setProperty('--vh', String(scroll.vh));
