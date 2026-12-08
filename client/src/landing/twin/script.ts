// Guion de la entrevista simulada del Digital Twin (prototipo: `escenas.js`). El scroll avanza la conversación: cada
// pregunta aparece, el gemelo "piensa" y escribe su respuesta marcando las palabras que salen del CV; el pasaje del
// CV que la respalda se resalta, las etiquetas del CV se encienden y la cabeza de partículas (campo, `shapes/head`)
// mueve la boca. Al final, el visitante puede probar otras preguntas.
//
// Corre como una tarea `write` de FrameDriver y no mide nada: las cajas salen del layout cacheado (`track`) y todo
// lo que escribe en el DOM lo escribe solo cuando cambia. El estado que comparte con la cabeza vive en `field/twin`.

import { setDebugSection } from '../engine/debug';
import { addTask, wake, type Frame } from '../engine/FrameDriver';
import { track } from '../engine/layout';
import { clamp, pinProgress } from '../engine/math';
import { scroll } from '../engine/scrollStore';
import { twin } from '../field/twin';

export interface TwinQA {
  q: string;
  a: string;
  /** Pasaje del CV que respalda la respuesta (0, 1, 2); −1 si el CV no lo dice. */
  src: number;
  /** Palabras de la respuesta que salen del CV: se marcan al escribirse. */
  hl: string[];
  /** Lo que el CV no dice, para la etiqueta punteada (solo si `src` es −1). */
  gh?: string;
}

export interface TwinCand {
  name: string;
  first: string;
  role: string;
  file: string;
  /** Resumen de la entrevista para lectores de pantalla (la conversación visible está oculta para ellos). */
  sr: string;
  tags: { t: string; k: string[] }[];
  pass: [string, string, string][];
  qa: TwinQA[];
  extra: TwinQA[];
}

export interface TwinLabels {
  /** Etiqueta de las respuestas: "{{first}} · simulación". */
  sim: (first: string) => string;
  /** Respuesta sin respaldo. */
  none: string;
  /** Etiqueta punteada de la cabeza: "{{label}} · no figura". */
  ghost: (label: string) => string;
}

export interface TwinDom {
  st: HTMLElement;
  pin: HTMLElement;
  chat: HTMLElement;
  /** Recorte de la conversación y su contenido: el contenido se baja con `transform` para quedar pegado abajo. */
  msgs: HTMLElement;
  roll: HTMLElement;
  head: HTMLElement;
  /** Mensajes de pregunta (`.gm-m.q`) y de respuesta (`.gm-m.a`), con su texto y su cita. */
  qs: HTMLElement[];
  as: HTMLElement[];
  texts: HTMLElement[];
  srcs: HTMLElement[];
  passes: HTMLElement[];
  asks: HTMLButtonElement[];
  extraBox: HTMLElement;
  /** Región `aria-live`: anuncia la respuesta de una pregunta de prueba cuando termina (la conversación visible está oculta para lectores de pantalla). */
  live: HTMLElement;
}

/** Tramos del recorrido (0–1): cuándo aparece cada pregunta y cuándo se escribe cada respuesta; luego, las preguntas para probar. */
const STEPS = [{ q: 0.08, a: [0.13, 0.28] }, { q: 0.34, a: [0.39, 0.53] }, { q: 0.6, a: [0.65, 0.78] }] as const;
const ASK_AT = 0.88;
const TYPE_CPS = 52;

const esc = (s: string): string => s.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'));

/** Texto escrito hasta `n` caracteres, con las palabras que salen del CV marcadas y, al terminar, la cita. */
function body(text: string, n: number, hl: string[], cite: string): string {
  let s = esc(text.slice(0, n));
  for (const t of hl) s = s.split(esc(t)).join(`<mark>${esc(t)}</mark>`);
  return s + (n >= text.length && cite ? `<sup class="gm-cite">${cite}</sup>` : '');
}

/** Dónde queda el borde superior de un elemento de un contenedor fijo, igual que `stickyRect` pero sin asignar. */
function stuckTop(pinTop: number, pinH: number, containerH: number, y: number): number {
  const top = pinTop - y;
  return Math.min(Math.max(top, 0), top + pinH - containerH);
}

export interface TwinScript {
  /** Cambia de candidato (o vuelve a escribir todo tras cambiar el idioma). */
  setCand(c: number, cands: TwinCand[], labels: TwinLabels): void;
  ask(i: number): void;
  dispose(): void;
}

export function startTwin(dom: TwinDom): TwinScript {
  const pin = track('twin:pin', dom.pin);
  const head = track('twin:head', dom.head, dom.st);
  const msgs = track('twin:msgs', dom.msgs);
  const roll = track('twin:roll', dom.roll);
  // Cuando el contenido cambia de alto (la última línea de una respuesta) el driver puede estar dormido: lo despierta.
  const rollRo = new ResizeObserver(() => wake(2));
  rollRo.observe(dom.roll);
  rollRo.observe(dom.msgs);
  let rollY = NaN;
  let rollWarm = 0;
  const passBoxes = dom.passes.map((el, i) => track(`twin:pass:${i}`, el, dom.st));

  const headRect = { x: 0, y: 0, w: 0, h: 0 };
  const passRect = { x: 0, y: 0, h: 0 };
  let cands: TwinCand[] = [];
  let labels: TwinLabels | null = null;
  let last: Record<number, string> = {};
  let used: Record<string, boolean> = {};
  let extra: { qa: TwinQA; a: HTMLElement; t: HTMLElement; s: HTMLElement; t0: number; shown: boolean; done: boolean; n: number } | null = null;
  let extraCur: TwinQA | null = null;

  const setAttr = (el: Element, name: string, value: string): void => {
    if (el.getAttribute(name) !== value) el.setAttribute(name, value);
  };
  const srcHtml = (d: TwinCand, qa: TwinQA): string => (qa.src >= 0 ? `<b>${qa.src + 1}</b>${esc(d.pass[qa.src]![0])}` : esc(labels!.none));

  function clearExtra(): void {
    dom.extraBox.replaceChildren();
    dom.live.textContent = '';
    extra = null;
    extraCur = null;
    used = {};
    dom.asks.forEach((b) => (b.disabled = false));
  }

  /** Candidato nuevo (o idioma nuevo): lo que depende de los datos y no de React. */
  function fill(): void {
    const d = cands[twin.cand];
    if (!d || !labels) return;
    dom.srcs.forEach((el, i) => {
      el.innerHTML = srcHtml(d, d.qa[i]!);
      setAttr(el, 'data-none', String(d.qa[i]!.src < 0));
    });
    dom.as.forEach((el, i) => setAttr(el, 'data-none', String(d.qa[i]!.src < 0)));
    clearExtra();
    twin.tags = d.tags.map((t) => ({ t: t.t, k: t.k, on: false }));
    twin.ghost = '';
    last = {};
    wake(2);
  }

  /** Pregunta de la tanda "pruébalo tú": la pregunta aparece y, un instante después, se escribe la respuesta. */
  function ask(i: number): void {
    const d = cands[twin.cand];
    if (!d || !labels || (extra && !extra.done) || used[`${twin.cand}:${i}`]) return;
    const qa = d.extra[i]!;
    used[`${twin.cand}:${i}`] = true;
    dom.asks[i]!.disabled = true;
    const q = document.createElement('div');
    q.className = 'gm-m q';
    q.setAttribute('data-on', 'true');
    const qs = document.createElement('small');
    qs.textContent = dom.qs[0]!.querySelector('small')?.textContent ?? '';
    const qp = document.createElement('p');
    qp.textContent = qa.q;
    q.append(qs, qp);
    const a = document.createElement('div');
    a.className = 'gm-m a';
    a.setAttribute('data-on', 'true');
    a.setAttribute('data-none', String(qa.src < 0));
    a.setAttribute('data-think', 'true');
    const as = document.createElement('small');
    as.textContent = labels.sim(d.first);
    const t = document.createElement('p');
    t.className = 'gm-t';
    const s = document.createElement('span');
    s.className = 'gm-src';
    s.setAttribute('data-on', 'false');
    s.innerHTML = srcHtml(d, qa);
    a.append(as, t, s);
    dom.extraBox.append(q, a);
    extra = { qa, a, t, s, t0: performance.now(), shown: false, done: false, n: -1 };
    extraCur = qa;
    wake(4);
  }

  const onTick = (frame: Frame): boolean => {
    const d = cands[twin.cand];
    if (!d || !labels || pin.box.height === 0) return false;
    const y = scroll.y;
    const vh = scroll.vh;
    const top = pin.box.top - y;
    // Lejos de la pantalla no hay nada que escribir: la cabeza (si sigue viva) queda en silencio.
    if (top > vh * 1.2 || top + pin.box.height < -vh * 0.2) {
      twin.speak = twin.think = twin.beam = 0;
      return false;
    }
    const still = scroll.reducedMotion;
    const p = still || scroll.poster ? 1 : pinProgress(top, pin.box.height, vh);
    let typing = false;
    let thinking = false;
    let curIdx = -1;
    let curN = 0;
    for (let i = 0; i < 3; i++) {
      const s = STEPS[i]!;
      const qa = d.qa[i]!;
      const qOn = p >= s.q;
      const aOn = p >= s.a[0];
      const n = Math.round(clamp((p - s.a[0]) / (s.a[1] - s.a[0])) * qa.a.length);
      const writing = aOn && n < qa.a.length;
      if (qOn && !aOn) thinking = true;
      if (writing) typing = true;
      if (aOn) {
        curIdx = i;
        curN = n;
      }
      const key = `${qOn ? 1 : 0}:${aOn ? 1 : 0}:${n}`;
      if (last[i] !== key) {
        last[i] = key;
        setAttr(dom.qs[i]!, 'data-on', String(qOn));
        setAttr(dom.as[i]!, 'data-on', String(aOn));
        setAttr(dom.as[i]!, 'data-think', String(qOn && !aOn));
        setAttr(dom.as[i]!, 'data-typing', String(writing));
        dom.texts[i]!.innerHTML = body(qa.a, n, qa.hl, qa.src >= 0 ? String(qa.src + 1) : '');
        setAttr(dom.srcs[i]!, 'data-on', String(n > qa.a.length * 0.55));
      }
    }

    // Preguntas para probar: solo después de la conversación guiada. Si se vuelve atrás, se limpian.
    const askOn = p >= ASK_AT;
    setAttr(dom.chat, 'data-ask', String(askOn));
    if (!askOn && (extra || extraCur)) clearExtra();

    let extraTyping = false;
    if (extra && !extra.done) {
      const e = still ? 1e6 : frame.now - extra.t0;
      if (e < 700 && !still) thinking = true;
      if (!extra.shown && (e >= 700 || still)) {
        extra.shown = true;
        extra.a.setAttribute('data-think', 'false');
      }
      const len = extra.qa.a.length;
      const m = extra.shown ? (still ? len : Math.min(len, Math.floor(((e - 700) / 1000) * TYPE_CPS))) : 0;
      if (m !== extra.n) {
        extra.n = m;
        extra.t.innerHTML = body(extra.qa.a, m, extra.qa.hl, extra.qa.src >= 0 ? String(extra.qa.src + 1) : '');
        extra.s.setAttribute('data-on', String(m > len * 0.55));
        extra.a.setAttribute('data-typing', String(m < len));
      }
      if (extra.shown && m >= len) {
        extra.done = true;
        extra.a.setAttribute('data-typing', 'false');
        dom.live.textContent = `${extra.qa.q} ${extra.qa.a}`;
      } else if (extra.shown) extraTyping = true;
    }

    // Pasaje resaltado: el que respalda la última respuesta (ninguno si la última no tiene respaldo).
    const cur = extraCur ?? (curIdx >= 0 ? d.qa[curIdx]! : null);
    const curLen = extraCur ? (extra ? extra.n : 0) : curN;
    const curText = cur ? cur.a.slice(0, Math.max(0, curLen)).toLowerCase() : '';
    const hold = cur && cur.src >= 0 ? cur.src : -1;
    const isTyping = typing || extraTyping;
    dom.passes.forEach((el, k) => setAttr(el, 'data-on', k === hold ? 'true' : 'false'));

    // Las etiquetas del CV se encienden cuando la palabra aparece en la respuesta; lo que no figura se muestra aparte.
    for (const tg of twin.tags) tg.on = curText !== '' && tg.k.some((k) => curText.includes(k));
    twin.ghost = cur && cur.src < 0 && curText.length > 6 && cur.gh ? labels.ghost(cur.gh) : '';
    twin.speak = isTyping && !still ? 1 : 0;
    twin.think = thinking && !still ? 1 : 0;
    twin.beam = isTyping && hold >= 0 && !still ? 1 : 0;

    // Conversación pegada abajo: la posición sale de las cajas cacheadas (la primera vez sin transición, para que no entre deslizándose).
    if (msgs.box.height > 0 && roll.box.height > 0) {
      const ry = Math.round(msgs.box.height - roll.box.height);
      if (ry !== rollY) {
        rollY = ry;
        dom.roll.style.setProperty('--gm-y', `${ry}px`);
      }
      if (rollWarm < 2 && ++rollWarm === 2) dom.roll.setAttribute('data-roll', 'live');
    }

    // Dónde están el pasaje y el hueco de la cabeza en pantalla (del layout cacheado, sin leer el DOM).
    const pb = hold >= 0 ? passBoxes[hold]!.box : null;
    if (pb && pb.width > 4) {
      passRect.x = pb.left + pb.width;
      passRect.y = stuckTop(pin.box.top, pin.box.height, pb.containerH ?? pb.height, y) + (pb.offsetY ?? 0) + pb.height / 2;
      passRect.h = pb.height;
      twin.pass = passRect;
    } else twin.pass = null; // en pantallas angostas el CV está oculto
    const hb = head.box;
    headRect.x = hb.left;
    headRect.y = stuckTop(pin.box.top, pin.box.height, hb.containerH ?? hb.height, y) + (hb.offsetY ?? 0);
    headRect.w = hb.width;
    headRect.h = hb.height;
    twin.head = headRect;

    return isTyping || thinking || (extra !== null && !extra.done);
  };
  const off = addTask('write', onTick);
  // Para QA: `__veebot.info().twin`.
  setDebugSection('twin', () => ({
    cand: twin.cand,
    speak: twin.speak,
    think: twin.think,
    beam: twin.beam,
    on: twin.tags.filter((t) => t.on).map((t) => t.t),
    ghost: twin.ghost,
    pass: twin.pass !== null,
    head: twin.head ? [Math.round(twin.head.x), Math.round(twin.head.y), Math.round(twin.head.w), Math.round(twin.head.h)] : null,
    extra: extra ? { n: extra.n, done: extra.done } : null,
  }));

  return {
    setCand(c, nextCands, nextLabels) {
      cands = nextCands;
      labels = nextLabels;
      twin.cand = c;
      fill();
    },
    ask,
    dispose() {
      off();
      setDebugSection('twin', null);
      pin.untrack();
      head.untrack();
      passBoxes.forEach((b) => b.untrack());
      rollRo.disconnect();
      msgs.untrack();
      roll.untrack();
      clearExtra();
      twin.speak = twin.think = twin.beam = 0;
      twin.pass = null;
      twin.head = null;
      twin.tags = [];
      twin.ghost = '';
    },
  };
}
