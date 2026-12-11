// Glifos de los carteles de sección (`SectionTag`): cada uno es una nube de puntos que, al entrar el cartel en pantalla,
// pasa del desorden a su forma, igual que el campo de partículas del fondo. Las coordenadas están en un lienzo de 28 × 28.

export type Tone =
  | 't' /* tono del cartel */
  | 'm' /* el mismo tono, atenuado */
  | 'k' /* tinta */
  | 'w' /* cálido: el naranja del candidato B */
  | 'h'; /* brillo */

export interface Dot {
  x: number;
  y: number;
  r: number;
  c: Tone;
  /** Grupo para los movimientos de reposo (ojos, boca, haz de la lupa…). */
  g?: string;
  /** Destino del segundo estado (la «?» que se ordena en «✓»), relativo a (x, y). */
  mx?: number;
  my?: number;
}

export interface GlyphSpec {
  w: number;
  h: number;
  dots: Dot[];
}

const dot = (x: number, y: number, r = 1.5, c: Tone = 't', g?: string): Dot => ({ x, y, r, c, g });
const ring = (cx: number, cy: number, rx: number, ry: number, n: number, a0 = 0, r = 1.4, c: Tone = 't'): Dot[] =>
  Array.from({ length: n }, (_, i) => {
    const a = a0 + (i * Math.PI * 2) / n;
    return dot(cx + rx * Math.cos(a), cy + ry * Math.sin(a), r, c);
  });
/** Puntos repartidos a lo largo de un segmento. */
const seg = (x0: number, y0: number, x1: number, y1: number, n: number, r = 1.5, c: Tone = 't'): Dot[] =>
  Array.from({ length: n }, (_, i) => dot(x0 + ((x1 - x0) * i) / (n - 1), y0 + ((y1 - y0) * i) / (n - 1), r, c));

/** «?» y «✓» con la misma cantidad de puntos: cada punto de la interrogación tiene su lugar en la tilde. */
const QUESTION: [number, number][] = [[9, 9.5], [10.2, 6.8], [12.3, 5.2], [14.8, 5.1], [17.1, 6.4], [18.4, 8.6], [18, 11.2], [16.2, 13], [14.4, 14.5], [14, 17.4], [14, 22.6]];
const CHECK: [number, number][] = [[5.5, 14.5], [7.4, 17.2], [9.3, 19.8], [11.4, 22], [14.2, 19.2], [16.6, 16], [18.9, 12.8], [21, 9.6], [23, 6.6], [24.8, 4.2], [12.6, 22.6]];

export const GLYPHS: Record<string, GlyphSpec> = {
  // Data: la grilla de una hoja (encabezado marcado) a la que se ordenan los puntos sueltos del PDF.
  data: {
    w: 28,
    h: 28,
    dots: [
      ...[6, 14, 22].map((x) => dot(x, 6, 2, 't')),
      ...[14, 22].flatMap((y) => [6, 14, 22].map((x) => dot(x, y, 1.5, 'm'))),
    ],
  },
  // Versus: dos puntas de flecha enfrentadas, una por candidato (la A mira a la derecha y la B, a la izquierda).
  versusA: {
    w: 20,
    h: 28,
    dots: [dot(3.5, 6.5, 1.9, 't', 'a'), dot(3.5, 14, 1.9, 't', 'a'), dot(3.5, 21.5, 1.9, 't', 'a'), dot(9.5, 10.2, 1.9, 't', 'a'), dot(9.5, 17.8, 1.9, 't', 'a'), dot(15.5, 14, 2.6, 't', 'a')],
  },
  versusB: {
    w: 20,
    h: 28,
    dots: [dot(16.5, 6.5, 1.9, 'w', 'b'), dot(16.5, 14, 1.9, 'w', 'b'), dot(16.5, 21.5, 1.9, 'w', 'b'), dot(10.5, 10.2, 1.9, 'w', 'b'), dot(10.5, 17.8, 1.9, 'w', 'b'), dot(4.5, 14, 2.6, 'w', 'b')],
  },
  // Misión: la V de VeeBot, un trazo teal y otro cálido que se encuentran abajo.
  mission: {
    w: 28,
    h: 28,
    dots: [
      ...seg(5, 5.5, 13.2, 22.5, 7, 1.7, 't'),
      ...seg(23, 5.5, 14.8, 22.5, 7, 1.7, 'w').slice(0, 6),
      dot(14, 24, 2, 't'),
    ],
  },
  // Planes: dos columnas, la de Starter baja y la de Agency alta con un punto cálido arriba (el recomendado).
  pricing: {
    w: 28,
    h: 28,
    dots: [
      ...[23, 17.5, 12].map((y) => dot(8.5, y, 1.9, 'k')),
      ...[23, 18.5, 14, 9.5].map((y) => dot(19.5, y, 2, 't')),
      dot(19.5, 5, 2.6, 'w', 'top'),
    ],
  },
  // Dudas: una «?» cuyos puntos se reordenan en «✓».
  faq: {
    w: 28,
    h: 28,
    dots: QUESTION.map(([x, y], i) => ({ ...dot(x, y, i === 10 ? 1.9 : 1.55, 't'), mx: CHECK[i]![0] - x, my: CHECK[i]![1] - y })),
  },
  // Búsqueda: aro de puntos y mango; un punto más brillante recorre el aro.
  search: {
    w: 28,
    h: 28,
    dots: [
      ...ring(12, 12, 7.2, 7.2, 12, -Math.PI / 4, 1.45),
      dot(18.6, 18.6, 1.7, 't'),
      dot(21.4, 21.4, 1.9, 't'),
      dot(24.2, 24.2, 2.1, 't'),
      dot(12 + 7.2 * Math.cos(-Math.PI / 4), 12 + 7.2 * Math.sin(-Math.PI / 4), 2.1, 'h', 'scan'),
    ],
  },
};

/** Generador determinista (Lehmer): el desorden de partida es el mismo en cada carga. */
function rng(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Dónde empieza cada punto: lejos y revuelto. Un radio de 11–17 unidades alrededor de su lugar. */
export function scatter(key: string, n: number): { sx: number; sy: number }[] {
  const rnd = rng(key.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7));
  return Array.from({ length: n }, () => {
    const a = rnd() * Math.PI * 2;
    const d = 11 + rnd() * 7;
    return { sx: Math.cos(a) * d, sy: Math.sin(a) * d };
  });
}
