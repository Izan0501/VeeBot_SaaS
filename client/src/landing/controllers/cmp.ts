// Controlador 3D del comparador (prototipo: `initCmp` de engine3d.js). iPhone titanio azul que entra girando y se
// balancea mientras el scroll recorre el tramo fijo; la pantalla (`DashCompare`) elige a los dos candidatos, pulsa
// "Iniciar comparación", analiza y muestra los resultados, mientras entran las dos tarjetas de los lados y la barra
// de análisis. Todo sale del progreso del scroll: va igual hacia atrás.
//
// Solo escribe cuando un valor cambia y nunca mide: las posiciones salen de `cmpMetrics` (medidas al montar).

import type { ControllerFactory } from '../engine/Stage';
import { fitDistance, lerp, rad, seg, sm } from '../engine/math';
import { scroll } from '../engine/scrollStore';
import { cmpMetrics, type CmpDom } from '../screens/cmpMetrics';
import { PHONE } from '../three/phone';

/** Etapa de la comparación según el progreso: 0 vacío · 1 elige A · 2 elige B · 3 analiza · 4 resultados. */
const stageOf = (p: number): number => (p < 0.16 ? 0 : p < 0.29 ? 1 : p < 0.4 ? 2 : p < 0.52 ? 3 : 4);

export const cmpController: ControllerFactory = (stage, assets) => {
  const ph = assets.phone('blue');
  stage.scene.add(ph.group);
  const screen = stage.addScreen('cmp-screen', ph.screen, PHONE.screenW, PHONE.screenCss.w, PHONE.screenCss.h);
  // Tarjetas, barra y pasos viven en el contenedor fijo de la etapa: se buscan una vez, al crear el controlador.
  const root = stage.slot.sticky ?? stage.slot.el;
  const cards = [...root.querySelectorAll<HTMLElement>('.cmp-side .cc')];
  const bar = root.querySelector<HTMLElement>('.cmp-bar');
  const steps = [...root.querySelectorAll<HTMLElement>('.cmp-steps span')];

  const written = new WeakMap<HTMLElement, Record<string, string>>();
  const setVar = (el: HTMLElement, name: string, value: string): void => {
    let w = written.get(el);
    if (!w) written.set(el, (w = {}));
    if (w[name] === value) return;
    w[name] = value;
    el.style.setProperty(name, value);
  };
  const setAttr = (el: HTMLElement, name: string, value: string): void => {
    if (el.dataset[name] !== value) el.dataset[name] = value;
  };

  let lastP = -1;
  let lastAspect = 0;
  let lastVersion = -1;
  let lastDom: CmpDom | null = null;
  let lastPose = '';
  let lastY = '';

  return {
    update() {
      const p = stage.progress;
      const cam = stage.camera;
      const dom = cmpMetrics.dom;
      if (p === lastP && cam.aspect === lastAspect && cmpMetrics.version === lastVersion && dom === lastDom) return false;
      lastP = p;
      lastAspect = cam.aspect;
      lastVersion = cmpMetrics.version;
      lastDom = dom;

      // Pose del teléfono: entra girando (0–0.13) y después se balancea hasta el final.
      cam.position.set(0, 0, fitDistance(cam.fov, cam.aspect, 8.6, 15.6, 1.02));
      cam.lookAt(0, 0, 0);
      const enter = sm(seg(p, 0, 0.13));
      const sway = sm(seg(p, 0.13, 1));
      const g = ph.group;
      g.rotation.y = lerp(rad(180 + 34), rad(-24), enter) + lerp(0, rad(50), sway);
      g.rotation.x = lerp(rad(10), rad(-6), sway);
      g.rotation.z = lerp(rad(-8), rad(7), sway);
      screen?.el.style.setProperty('--gl', (0.05 + Math.abs(Math.sin(g.rotation.y)) * 0.28).toFixed(3));

      // Pantalla: etapa de la comparación, botón pulsado y desplazamiento.
      const cmp = stageOf(p);
      if (dom) {
        setAttr(dom.dash, 'cmp', String(cmp));
        setAttr(dom.dash, 'press', p >= 0.375 && p < 0.4 ? 'on' : 'off');
        const { y0, y1 } = cmpMetrics;
        const y = cmp < 4 ? y0 * sm(seg(p, 0.12, 0.18)) : lerp(y0, y1, sm(seg(p, 0.54, 0.96)));
        const t = `translate3d(0, ${-y.toFixed(1)}px, 0)`;
        if (t !== lastY) {
          lastY = t;
          dom.scrollIn.style.transform = t;
        }
      }

      // Tarjetas de los lados (entran desde afuera, con su anillo de score que se llena) y barra de análisis.
      // Con movimiento reducido las tarjetas no se deslizan.
      const slide = scroll.reducedMotion ? 0 : 48;
      const ca = sm(seg(p, 0.16, 0.24));
      const cb = sm(seg(p, 0.29, 0.37));
      const a = cards[0];
      const b = cards[1];
      if (a) {
        setVar(a, '--o', ca.toFixed(3));
        setVar(a, '--x', `${((1 - ca) * -slide).toFixed(1)}px`);
        setVar(a, '--sv', (0.91 * sm(seg(p, 0.2, 0.34))).toFixed(3));
      }
      if (b) {
        setVar(b, '--o', cb.toFixed(3));
        setVar(b, '--x', `${((1 - cb) * slide).toFixed(1)}px`);
        setVar(b, '--sv', (0.84 * sm(seg(p, 0.33, 0.46))).toFixed(3));
      }
      if (bar) {
        setVar(bar, '--o', sm(seg(p, 0.34, 0.4)).toFixed(3));
        setVar(bar, '--wo', sm(seg(p, 0.6, 0.66)).toFixed(3));
        const act = p < 0.44 ? 0 : p < 0.48 ? 1 : p < 0.54 ? 2 : 3;
        steps.forEach((el, i) => setAttr(el, 'st', i < act ? 'done' : i === act ? 'on' : 'idle'));
      }

      // Solo se dibuja en 3D si cambió la pose; el resto es DOM y el canvas conserva su último cuadro.
      const pose = `${g.rotation.x.toFixed(5)}|${g.rotation.y.toFixed(5)}|${g.rotation.z.toFixed(5)}|${cam.position.z.toFixed(4)}`;
      if (pose === lastPose) return false;
      lastPose = pose;
      return true;
    },
    dispose() {
      // Sin motor (contexto perdido) las tarjetas y la barra quedan a la vista, como sin WebGL.
      for (const el of [...cards, ...(bar ? [bar] : [])]) for (const n of ['--o', '--x', '--sv', '--wo']) el.style.removeProperty(n);
      screen?.el.style.removeProperty('--gl');
    },
  };
};
