// Cartel del Digital Twin. No es una etiqueta: es el gemelo en miniatura. El medallón dibuja los puntos del mismo modelo
// que la cabeza grande de al lado (María o Carlos, con sus rasgos), que gira hacia el mouse, mueve las pupilas, parpadea
// y reacciona a lo que pasa en la entrevista: al "pensar" mira hacia arriba y el anillo gira; al hablar abre la boca, el
// anillo late y las barras de voz suben. El nombre del candidato rueda cuando se cambia de candidato.
//
// Presupuestos: el canvas se redibuja solo cuando algo cambia (mouse, parpadeo, voz, cambio de candidato, tema) y la
// tarea del driver pide cuadros únicamente mientras algo se mueve; sin estado de React por cuadro. Con movimiento
// reducido o `?poster=1`, un solo dibujo quieto. Fuera de la vista no hace nada.

import { useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { useTheme } from '../../context/ThemeContext';
import { addTask, wake } from '../engine/FrameDriver';
import { clamp } from '../engine/math';
import { scroll } from '../engine/scrollStore';
import { twin } from '../field/twin';
import { Label, useTagReveal } from './SectionTag';
import { drawMini, miniState, type MiniState } from './twinMini';
import '../styles/tokens.css';
import '../styles/tag.css';

/** Lado del medallón, en px CSS. */
const SIZE = 38;

export default function TwinTag({ cand, label, names }: { cand: number; label: string; names: [string, string] }) {
  const root = useRef<HTMLSpanElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { isDarkMode } = useTheme();
  // Estado del dibujo, fuera de React. `cand`/`dark` los actualizan los efectos de abajo.
  const st = useRef<MiniState>(miniState(cand));
  const ctl = useRef({ dirty: true, center: { x: 0, y: 0 }, blinkReq: false, draw: () => {} });
  const lastCand = useRef(cand);

  useTagReveal(root, (visible) => {
    if (!visible) return;
    ctl.current.dirty = true;
    measure();
    wake(60);
  });

  /** Centro del medallón en el viewport: se mide al entrar en pantalla y al cambiar el tamaño, nunca en el loop. */
  function measure(): void {
    const c = canvas.current;
    if (!c) return;
    const r = c.getBoundingClientRect();
    ctl.current.center.x = r.left + r.width / 2;
    ctl.current.center.y = r.top + r.height / 2;
  }

  // Canvas: tamaño real según el DPR y la función de dibujo.
  useLayoutEffect(() => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const fit = (): void => {
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      c.width = Math.round(SIZE * dpr);
      c.height = Math.round(SIZE * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctl.current.dirty = true;
    };
    fit();
    ctl.current.draw = () => drawMini(g, SIZE, st.current, scroll.time);
    const onResize = (): void => {
      fit();
      measure();
      wake(3);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // `measure` solo lee refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tema y candidato: se redibuja (el cruce de un candidato al otro dura ~0.45 s).
  useEffect(() => {
    st.current.dark = isDarkMode;
    ctl.current.dirty = true;
    wake(3);
  }, [isDarkMode]);
  useEffect(() => {
    const s = st.current;
    if (lastCand.current !== cand) {
      s.prev = s.cand;
      s.cand = cand;
      s.mix = scroll.reducedMotion || scroll.poster ? 1 : 0;
      lastCand.current = cand;
    }
    ctl.current.dirty = true;
    wake(40);
  }, [cand]);

  // Animación: una tarea de la fase `write` que solo pide cuadros mientras algo se mueve.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const s = st.current;
    const c = ctl.current;
    if (scroll.reducedMotion || scroll.poster) {
      // Un dibujo quieto, con el mouse y la voz ignorados.
      s.intro = 1;
      c.draw();
      return;
    }
    s.intro = el.dataset.in === 'true' ? 1 : 0;
    let introT0 = -1;
    let blinkT = -1;
    let speak = '';
    let think = '';
    const off = addTask('write', (f) => {
      if (el.dataset.vis !== 'true' && !c.dirty) return false;
      let moving = false;
      // Entrada: los puntos aparecen del centro hacia afuera cuando el cartel entra en pantalla.
      if (el.dataset.in === 'true' && s.intro < 1) {
        if (introT0 < 0) introT0 = f.time;
        s.intro = clamp((f.time - introT0) / 1.1);
        moving = true;
      }
      // Cabeza hacia el mouse (como la grande): el giro y la mirada se suavizan.
      const p = scroll.pointer;
      const dx = p.on ? clamp((p.cx - c.center.x) / (scroll.vw * 0.5), -1, 1) : 0;
      const dy = p.on ? clamp((p.cy - c.center.y) / (scroll.vh * 0.5), -1, 1) : 0;
      const sp = twin.speak ? 1 : 0;
      const th = twin.think ? 1 : 0;
      const k = 1 - Math.exp(-f.dt * 9);
      s.speak += (sp - s.speak) * k;
      s.think += (th - s.think) * k;
      const ty = dx * 0.5;
      const tp = dy * 0.22 + Math.sin(f.time * 6) * 0.014 * s.speak;
      const gx = clamp((p.on ? clamp((p.cx - c.center.x) / (scroll.vw * 0.35), -1, 1) : 0) * (1 - s.think) + 0.85 * s.think, -1, 1);
      const gy = (p.on ? clamp((p.cy - c.center.y) / (scroll.vh * 0.35), -1, 1) : 0) * (1 - s.think) - 0.9 * s.think;
      if (Math.abs(ty - s.yaw) > 0.002 || Math.abs(tp - s.pitch) > 0.002 || Math.abs(gx - s.gx) > 0.004 || Math.abs(gy - s.gy) > 0.004) moving = true;
      s.yaw += (ty - s.yaw) * k;
      s.pitch += (tp - s.pitch) * k;
      s.gx += (gx - s.gx) * k;
      s.gy += (gy - s.gy) * k;
      if (s.speak > 0.02 || Math.abs(s.think - th) > 0.01) moving = true;
      // Parpadeo (lo pide un temporizador cada pocos segundos).
      if (c.blinkReq) {
        c.blinkReq = false;
        blinkT = f.time;
      }
      if (blinkT >= 0) {
        const u = (f.time - blinkT) / 0.16;
        s.blink = u >= 1 ? 0 : Math.sin(Math.PI * u);
        if (u >= 1) blinkT = -1;
        moving = true;
      }
      // Cruce de un candidato al otro.
      if (s.mix < 1) {
        s.mix = clamp(s.mix + f.dt / 0.45);
        moving = true;
      }
      // Estados para el CSS (anillo y barras): solo cuando cambian.
      const nsp = String(!!sp);
      const nth = String(!!th);
      if (nsp !== speak) el.dataset.speak = speak = nsp;
      if (nth !== think) el.dataset.think = think = nth;
      if (moving || c.dirty) {
        c.dirty = false;
        c.draw();
      }
      return moving;
    });
    // Parpadeo cada 3–5.5 s mientras el cartel esté a la vista.
    let timer = 0;
    const next = (): void => {
      timer = window.setTimeout(() => {
        if (el.dataset.vis === 'true') {
          c.blinkReq = true;
          wake(14);
        }
        next();
      }, 3200 + Math.random() * 2300);
    };
    next();
    const ro = new ResizeObserver(() => measure());
    ro.observe(el);
    return () => {
      off();
      window.clearTimeout(timer);
      ro.disconnect();
    };
    // `measure` solo lee refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <span ref={root} className="stag" data-kind="twin" data-c={cand} style={{ '--n': Array.from(label).length } as CSSProperties}>
      <span className="stag-sr">{label}</span>
      <span className="stw-por" aria-hidden="true">
        <i className="stw-ring" />
        <canvas ref={canvas} className="stw-cv" style={{ width: SIZE, height: SIZE }} />
      </span>
      <Label text={label} />
      <span className="stw-div" aria-hidden="true" />
      <span className="stw-names" aria-hidden="true">
        <span className="stw-n" data-c="1">{names[1]}</span>
        <span className="stw-n" data-c="0">{names[0]}</span>
      </span>
      <span className="stw-bars" aria-hidden="true"><i /><i /><i /><i /><i /></span>
    </span>
  );
}
