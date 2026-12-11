// Guion de la pantalla de la Mac: qué se ve en cada punto del recorrido. Todo sale del progreso del scroll (no hay
// animaciones por tiempo), así que va igual hacia adelante que hacia atrás y ningún tramo queda quieto.
// Solo escribe `transform`, `translate`, `opacity` y `visibility`, y solo cuando el valor cambia: nunca mide.

import { lerp, seg, sm } from '../engine/math';
import { MAC_SCREENS, macMetrics, type MacDom, type MacScreen } from '../screens/macMetrics';

/** Tramo del recorrido (0 a 1) en que cada pantalla se desplaza. Entre el fin de una y el inicio de la otra, entra. */
const MOVE: Record<MacScreen, [number, number]> = {
  candidates: [0.25, 0.36],
  analytics: [0.44, 0.6],
  twin: [0.68, 0.83],
  compare: [0.9, 0.99],
};
/** La conversación del gemelo y los resultados del comparador empiezan mientras su pantalla todavía entra. */
const CHAT: [number, number] = [0.65, 0.83];
const RESULTS: [number, number] = [0.87, 0.98];

/** Mensajes del chat, en tramos de `CHAT`: cuándo aparece cada uno y, en las respuestas, cuándo se escribe. */
const BEATS: { in: [number, number]; type?: [number, number] }[] = [
  { in: [0, 0.1] },
  { in: [0.12, 0.2], type: [0.15, 0.46] },
  { in: [0.5, 0.58] },
  { in: [0.62, 0.7], type: [0.65, 0.96] },
];
/** Subida lenta del hilo a lo largo de toda la conversación (px): mientras se escribe, también se mueve. */
const DRIFT = 80;
/** Tarjeta ganadora, la otra y el veredicto, en tramos de `RESULTS`: cuándo entra cada uno y desde dónde (px). */
const CARDS: { in: [number, number]; x: number; y: number }[] = [
  { in: [0, 0.4], x: -56, y: 0 },
  { in: [0.15, 0.55], x: 56, y: 0 },
  { in: [0.45, 0.85], x: 0, y: 48 },
];

/** Casi lineal, apenas suavizado en las puntas: el contenido nunca se frena del todo mientras hay scroll. */
const soft = (x: number): number => lerp(x, sm(x), 0.35);

type Prop = 'transform' | 'translate' | 'opacity' | 'visibility';
const written = new WeakMap<HTMLElement, Partial<Record<Prop, string>>>();

function set(el: HTMLElement, prop: Prop, value: string): void {
  let w = written.get(el);
  if (!w) written.set(el, (w = {}));
  if (w[prop] === value) return;
  w[prop] = value;
  el.style[prop] = value;
}

/** Aparición de un bloque: `a` de 0 (fuera, desplazado `x`, `y`) a 1 (en su lugar). */
function enter(el: HTMLElement, a: number, x: number, y: number): void {
  set(el, 'opacity', a.toFixed(3));
  set(el, 'translate', `${((1 - a) * x).toFixed(1)}px ${((1 - a) * y).toFixed(1)}px`);
}

/**
 * Escribe la pantalla para el progreso `t` del recorrido. Con `still` (movimiento reducido) las pantallas se
 * reemplazan sin deslizarse y la conversación y los resultados se ven completos. Devuelve la pantalla activa.
 */
export function writeMacScreen(dom: MacDom, t: number, still: boolean): number {
  // Cuánto entró cada pantalla: la primera está desde el principio.
  const entered = MAC_SCREENS.map((name, i) => {
    if (i === 0) return 1;
    const e = seg(t, MOVE[MAC_SCREENS[i - 1]!][1], MOVE[name][0]);
    return still ? Number(e >= 0.5) : soft(e);
  });

  let active = 0;
  MAC_SCREENS.forEach((name, i) => {
    const { layer, body } = dom.screens[name];
    const own = entered[i]!;
    const next = entered[i + 1] ?? 0;
    if (own >= 0.5) active = i;
    const shown = own > 0 && next < 1;
    // `inherit`: si la pantalla entera está oculta (tapa cerrada), la capa también.
    set(layer, 'visibility', shown ? 'inherit' : 'hidden');
    if (!shown) return;
    // Entra desde abajo cubriendo a la anterior, que sube más despacio: da profundidad sin dejar huecos.
    const offset = next > 0 ? -22 * next : 100 * (1 - own);
    set(layer, 'transform', offset ? `translate3d(0, ${offset.toFixed(2)}%, 0)` : 'none');
    const y = macMetrics.scroll[name] * soft(seg(t, ...MOVE[name]));
    set(body, 'transform', `translate3d(0, ${(-y).toFixed(1)}px, 0)`);
  });
  const screen = MAC_SCREENS[active]!;
  if (dom.root.dataset.screen !== screen) dom.root.dataset.screen = screen;

  // La conversación va anclada abajo, como un chat: cada mensaje que llega empuja a los anteriores.
  const chat = still ? 1 : seg(t, ...CHAT);
  const arrived = dom.chat.map((_, i) => (BEATS[i] ? sm(seg(chat, ...BEATS[i]!.in)) : 1));
  let used = 0;
  dom.chat.forEach(({ end }, i) => (used += i === 0 ? end : arrived[i]! * (end - dom.chat[i - 1]!.end)));
  const lift = Math.max(0, dom.chatRoom - used - DRIFT * chat);
  dom.chat.forEach(({ el, words }, i) => {
    const beat = BEATS[i];
    if (!beat) return;
    set(el, 'opacity', arrived[i]!.toFixed(3));
    set(el, 'translate', `0px ${(lift + (1 - arrived[i]!) * 28).toFixed(1)}px`);
    if (!beat.type) return;
    const typed = Math.round(seg(chat, ...beat.type) * words.length);
    words.forEach((w, j) => set(w, 'visibility', j < typed ? 'inherit' : 'hidden'));
  });

  const results = still ? 1 : seg(t, ...RESULTS);
  dom.results.forEach((el, i) => {
    const card = CARDS[i];
    if (card) enter(el, sm(seg(results, ...card.in)), card.x, card.y);
  });

  return active;
}
