// Único requestAnimationFrame de la landing (ADR-16). Orden por cuadro:
//   1. Lenis   2. medición pendiente (solo si algo cambió)   3. update: progresos y suavizados
//   4. write: estilos y atributos DOM por ref   5. render 3D, solo si alguna vista quedó sucia
// Cuando nada se mueve, el loop se detiene; cualquier scroll, puntero o resize lo despierta.

import type Lenis from 'lenis';
import { flushLayout, invalidateLayout } from './layout';
import { scroll, updateViewport } from './scrollStore';

export interface Frame {
  /** Tiempo en segundos desde el arranque del driver. */
  time: number;
  /** Delta acotado a 50 ms, en segundos. */
  dt: number;
  /** Timestamp crudo del rAF, en ms. */
  now: number;
  /** Milisegundos desde el cuadro anterior, sin acotar (muestreo de FPS del motor 3D). */
  interval: number;
  /** `true` si el cuadro anterior agendó este (loop continuo); `false` si lo despertó un evento tras el reposo. */
  chained: boolean;
}

/** Devuelve `true` mientras siga animando: mantiene vivo el loop. */
export type Task = (frame: Frame) => boolean | void;
type Phase = 'update' | 'write';

const tasks: Record<Phase, Set<Task>> = { update: new Set(), write: new Set() };
let render: ((frame: Frame) => void) | null = null;
let renderRequested = false;

let raf = 0;
let running = false;
let started = false;
let last = 0;
let t0 = 0;
/** Cuadros que se siguen ejecutando después de un evento, aunque ninguna tarea pida más. */
let wakeFrames = 0;
let lenis: Lenis | null = null;
/** Invalida una carga diferida de Lenis que llegue después de detener o reiniciar el driver. */
let lenisGen = 0;

let inTick = false;
/** Si el próximo cuadro lo agenda el anterior: solo esos intervalos miden la velocidad real del loop. */
let chainedNext = false;

function tick(now: number): void {
  raf = 0;
  inTick = true;
  const interval = now - last;
  const dt = Math.min(0.05, Math.max(0, interval / 1000));
  last = now;
  const frame: Frame = { time: (now - t0) / 1000, dt, now, interval, chained: chainedNext };
  scroll.time = frame.time;
  scroll.dt = dt;

  let active = false;
  if (lenis) {
    lenis.raf(now);
    scroll.y = lenis.scroll;
    if (lenis.isScrolling) active = true;
  }

  flushLayout();
  for (const task of tasks.update) if (task(frame)) active = true;
  for (const task of tasks.write) if (task(frame)) active = true;

  if (renderRequested && render) {
    renderRequested = false;
    render(frame);
  }

  if (wakeFrames > 0) {
    wakeFrames--;
    active = true;
  }
  inTick = false;
  // Un solo rAF pendiente a la vez: lo que se pidió durante este cuadro se atiende en el siguiente.
  if ((active || renderRequested) && running && !raf) {
    raf = requestAnimationFrame(tick);
    chainedNext = true;
  }
}

/** Despierta el loop; `frames` cuadros garantizados para que los suavizados converjan. */
export function wake(frames = 2): void {
  wakeFrames = Math.max(wakeFrames, frames);
  if (running && !raf && !inTick) {
    last = performance.now();
    raf = requestAnimationFrame(tick);
    chainedNext = false;
  }
}

/** Pide un render 3D en el próximo cuadro (lo llaman las vistas que quedaron sucias). */
export function requestRender(): void {
  renderRequested = true;
  wake(1);
}

export function addTask(phase: Phase, task: Task): () => void {
  tasks[phase].add(task);
  wake();
  return () => {
    tasks[phase].delete(task);
  };
}

export function setRenderer(fn: ((frame: Frame) => void) | null): void {
  render = fn;
  if (fn) requestRender();
}

export const getLenis = (): Lenis | null => lenis;

/** Para QA: si el driver está activo y cuántas tareas y listeners tiene registrados. */
export const driverStats = (): { started: boolean; tasks: number; renderer: boolean; lenis: boolean } => ({
  started,
  tasks: tasks.update.size + tasks.write.size,
  renderer: render !== null,
  lenis: lenis !== null,
});

const onScroll = (): void => {
  if (!lenis) scroll.y = window.scrollY;
  wake();
};
const onPointer = (e: PointerEvent): void => {
  scroll.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  scroll.pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  scroll.pointer.cx = e.clientX;
  scroll.pointer.cy = e.clientY;
  scroll.pointer.on = e.pointerType !== 'touch';
  wake();
};
const onLeave = (): void => {
  scroll.pointer.on = false;
};
const onResize = (): void => {
  updateViewport();
  invalidateLayout();
  requestRender();
  wake(4);
};
const onInput = (): void => wake(4);
const onVisibility = (): void => {
  if (document.visibilityState === 'visible') wake(4);
};

export interface DriverOptions {
  /** Scroll suave con Lenis (rueda del mouse). El táctil queda nativo en todos los tiers. */
  smooth: boolean;
}

export function startDriver({ smooth }: DriverOptions): void {
  if (started) return;
  started = true;
  running = true;
  t0 = last = performance.now();
  scroll.y = window.scrollY;
  updateViewport();
  document.documentElement.style.setProperty('--vh', String(scroll.vh));
  if (smooth && !scroll.reducedMotion) {
    // Lenis va en un chunk aparte (9 KB gzip): no hace falta para el primer render. Hasta que llega, el scroll
    // es el nativo. Si el driver se detuvo (o se reinició) mientras cargaba, no se crea.
    const gen = ++lenisGen;
    void import('lenis').then(({ default: LenisCtor }) => {
      if (gen !== lenisGen || !started) return;
      lenis = new LenisCtor({ autoRaf: false, smoothWheel: true, syncTouch: false });
      lenis.on('scroll', () => wake());
      wake();
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('pointermove', onPointer, { passive: true });
  document.documentElement.addEventListener('mouseleave', onLeave);
  window.addEventListener('resize', onResize);
  window.addEventListener('wheel', onInput, { passive: true });
  window.addEventListener('touchstart', onInput, { passive: true });
  window.addEventListener('keydown', onInput);
  document.addEventListener('visibilitychange', onVisibility);
  wake(4);
}

export function stopDriver(): void {
  if (!started) return;
  started = false;
  running = false;
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  lenisGen++;
  lenis?.destroy();
  lenis = null;
  window.removeEventListener('scroll', onScroll);
  window.removeEventListener('pointermove', onPointer);
  document.documentElement.removeEventListener('mouseleave', onLeave);
  scroll.pointer.on = false;
  window.removeEventListener('resize', onResize);
  window.removeEventListener('wheel', onInput);
  window.removeEventListener('touchstart', onInput);
  window.removeEventListener('keydown', onInput);
  document.removeEventListener('visibilitychange', onVisibility);
}

/** Desplazamiento programático (anclas del navbar), por Lenis si está activo. */
export function scrollToY(y: number): void {
  if (lenis) lenis.scrollTo(y);
  else window.scrollTo({ top: y, behavior: scroll.reducedMotion ? 'auto' : 'smooth' });
  wake(4);
}
