// Botones flotantes (prototipo: `.fbtn`): volver arriba, con un anillo que muestra cuánto se leyó de la página, y el
// cambio de tema. El anillo (`--sp`) y la visibilidad del botón los escribe la fase `write` del driver solo cuando
// cambian: no hay estado de React por cuadro. Reemplazan al `ScrollToTopBtn` y al `ThemeController` de la landing vieja.

import { ArrowUp, Moon, Sun } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../context/ThemeContext';
import { addTask, scrollToY } from '../engine/FrameDriver';
import { track } from '../engine/layout';
import { clamp } from '../engine/math';
import { scroll } from '../engine/scrollStore';
import '../styles/tokens.css';
import '../styles/floating.css';

/** Desde cuántos px de scroll aparece el botón de volver arriba. */
const SHOW_AT = 40;

export default function FloatingActions() {
  const { t } = useTranslation();
  const { isDarkMode, toggleTheme } = useTheme();
  const top = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // El alto del documento sale del layout cacheado (lo mide el ResizeObserver de `layout`).
    const doc = track('float:doc', document.documentElement);
    let on = '';
    let sp = '';
    const off = addTask('write', () => {
      const el = top.current;
      if (!el) return;
      const nextOn = String(scroll.y > SHOW_AT);
      if (nextOn !== on) el.dataset.on = on = nextOn;
      const nextSp = clamp(scroll.y / Math.max(1, doc.box.height - scroll.vh)).toFixed(3);
      if (nextSp !== sp) el.style.setProperty('--sp', (sp = nextSp));
    });
    return () => {
      off();
      doc.untrack();
    };
  }, []);

  return (
    <div className="vb">
      <button ref={top} className="fbtn fb-top" type="button" aria-label={t('landing.float.top')} onClick={() => scrollToY(0)}>
        <svg className="fb-ring" viewBox="0 0 100 100" aria-hidden="true"><circle className="t" cx="50" cy="50" r="46" /><circle className="v" cx="50" cy="50" r="46" /></svg>
        <ArrowUp className="i" style={{ position: 'relative' }} />
      </button>
      <button className="fbtn fb-th" type="button" aria-label={t(isDarkMode ? 'landing.float.toLight' : 'landing.float.toDark')} title={t(isDarkMode ? 'landing.float.toLight' : 'landing.float.toDark')} onClick={toggleTheme}>
        {isDarkMode ? <Sun className="i" /> : <Moon className="i" />}
      </button>
    </div>
  );
}
