// Dashboard de muestra dentro del iPhone del comparador (prototipo: Dashboard.dc.html con embed="phone" y
// start="compare"). Es decorativo: el contenedor del teléfono tiene role="img" y este árbol es `inert`.
//
// El controlador 3D (`controllers/cmp`) escribe `data-cmp` (qué candidatos hay elegidos, si analiza o si ya hay
// resultados), `data-press` y el desplazamiento según el progreso del scroll. Lo que hay que medir se resuelve acá,
// fuera del loop (contrato en `cmpMetrics`).

import { Bot, Menu, Trash2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { wake } from '../engine/FrameDriver';
import CompareScreen from './CompareScreen';
import { cmpMetrics } from './cmpMetrics';
import '../styles/dash.css';
import '../styles/dash-mac.css';

/** Suma de offsetTop hasta `root` (los offsets ignoran los transforms, incluido el del propio teléfono). */
function offsetWithin(el: HTMLElement, root: HTMLElement): number {
  let y = 0;
  let n: HTMLElement | null = el;
  while (n && n !== root) {
    y += n.offsetTop;
    n = n.offsetParent as HTMLElement | null;
  }
  return y;
}

/** Cuánto hay que desplazar para ver los selectores completos, y el máximo con los resultados abiertos. */
function measure(dash: HTMLElement): { y0: number; y1: number } {
  const view = dash.querySelector<HTMLElement>('.scroll')!;
  const inner = dash.querySelector<HTMLElement>('.scroll-in')!;
  const sel = dash.querySelector<HTMLElement>('.cp-sel')!;
  const prevCmp = dash.dataset.cmp;
  dash.dataset.measure = '';
  dash.dataset.cmp = '4';
  const y0 = Math.max(0, offsetWithin(sel, inner) + sel.offsetHeight + 24 - view.clientHeight);
  const y1 = Math.max(y0, inner.offsetHeight - view.clientHeight);
  delete dash.dataset.measure;
  if (prevCmp === undefined) delete dash.dataset.cmp;
  else dash.dataset.cmp = prevCmp;
  return { y0, y1 };
}

export default function DashCompare() {
  const { i18n } = useTranslation();
  const root = useRef<HTMLDivElement>(null);

  // Mediciones: después del primer cuadro (la pantalla está oculta hasta que el motor la revela), al cargar las
  // fuentes y al cambiar de idioma (los textos cambian de largo).
  useEffect(() => {
    const dash = root.current;
    if (!dash) return;
    let alive = true;
    const run = () => {
      if (!alive) return;
      const { y0, y1 } = measure(dash);
      cmpMetrics.y0 = y0;
      cmpMetrics.y1 = y1;
      cmpMetrics.version++;
      cmpMetrics.dom = { dash, scrollIn: dash.querySelector<HTMLElement>('.scroll-in')! };
      wake(2);
    };
    const raf = requestAnimationFrame(run);
    void document.fonts?.ready.then(run);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      cmpMetrics.dom = null;
    };
  }, [i18n.language]);

  return (
    <div ref={root} className="dash" data-embed="phone" data-screen="compare" data-cmp="0" data-press="off" inert>
      <div className="mbar">
        <span className="mbar-btn"><Menu className="i" /></span>
        <img src="/Favicon.png" alt="" width={28} height={28} />
        <span className="mbar-co">VeeBot.ai</span>
      </div>
      <div className="main">
        <div className="dh">
          <div>
            <p className="dh-t">Talent Hub</p>
            <p className="dh-s">VeeBot.ai</p>
          </div>
          <span className="dh-b"><Trash2 className="i" /></span>
        </div>
        <div className="scroll">
          <div className="scroll-in">
            <div className="scr" data-s="compare"><CompareScreen chosen /></div>
          </div>
        </div>
        <div className="fab"><Bot className="i" /></div>
      </div>
    </div>
  );
}
