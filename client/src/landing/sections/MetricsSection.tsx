// Sección 3, Métricas (prototipo: sección `#analytics` de Main.dc.html). Encabezado, MacBook fija durante el
// recorrido y su cierre (`screens/macMetrics`) con el dashboard (sidebar nuevo, decisión 7) y bento de cifras. El dashboard va en un chunk diferido:
// está oculto hasta que el motor lo revela (o, sin WebGL, se muestra plano con tamaño fijo).

import { Brain, Clock, Target } from 'lucide-react';
import { lazy, Suspense, useRef, type CSSProperties } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import StageSlot from '../engine/StageSlot';
import { useReveal } from '../engine/useReveal';
import { MAC_PIN_VH, MAC_TOUR_END } from '../screens/macMetrics';
import '../styles/tokens.css';
import '../styles/landing.css';
import '../styles/metrics.css';

const DashMac = lazy(() => import('../screens/DashMac'));

/** Alturas de las barras de precisión (prototipo). */
const BARS = ['40%', '60%', '45%', '80%', '55%', '90%', '75%', '100%'];

export default function MetricsSection() {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);
  const steps = t('landing.mac.steps', { returnObjects: true }) as string[];

  return (
    <div className="vb" ref={root}>
      <section id="analytics" className="ana">
        <div className="vwrap ana-head rv">
          <h2 className="h2"><Trans i18nKey="landing.mac.title" components={{ acc: <span className="acc" /> }} /></h2>
          <p className="lede">{t('landing.mac.lede')}</p>
        </div>

        <StageSlot id="mac" fov={22} pinned={{ vh: MAC_PIN_VH, poster: 0.55 * MAC_TOUR_END }}>
          <div className="pl pl-screen pl-mac" data-pl="mac-screen" role="img" aria-label={t('landing.mac.figure')}>
            <Suspense fallback={null}>
              <DashMac />
            </Suspense>
            <div className="notch" />
            <div className="mac-off" />
            <div className="pl-glare" />
          </div>
          <div className="mac-steps" aria-hidden="true">
            {/* `key` por posición: al cambiar de idioma los nodos se conservan, que son los que marca el controlador. */}
            {steps.map((s, i) => <span key={i} data-mac-step={i} data-on={String(i === 0)}>{s}</span>)}
          </div>
        </StageSlot>

        <div className="vwrap">
          <div className="bento">
            <div className="bc b1 rv">
              <div>
                <span className="bc-tag"><Target className="i" />{t('landing.mac.bento.accuracyTag')}</span>
                <h3>94.8%</h3>
                <p>{t('landing.mac.bento.accuracyText')}</p>
              </div>
              <div className="bc-bars" aria-hidden="true">{BARS.map((h, i) => <div key={i} style={{ '--h': h } as CSSProperties}><i /></div>)}</div>
            </div>
            <div className="bc rv" style={{ '--dl': '120ms' } as CSSProperties}>
              <div>
                <span className="bc-tag w"><Clock className="i" />{t('landing.mac.bento.speedTag')}</span>
                <h3>-70%</h3>
                <p>{t('landing.mac.bento.speedText')}</p>
              </div>
              <div className="sp" aria-hidden="true">
                <div><i /></div>
                <div className="n"><i /></div>
                <p><span>{t('landing.mac.bento.before')}</span><span>{t('landing.mac.bento.after')}</span></p>
              </div>
            </div>
            <div className="bc b3 rv" style={{ '--dl': '200ms' } as CSSProperties}>
              <div>
                <span className="bc-tag"><Brain className="i" />{t('landing.mac.bento.engineTag')}</span>
                <h4>{t('landing.mac.bento.processed')}</h4>
                <p>{t('landing.mac.bento.processedText')}</p>
              </div>
              <div className="b3-r">
                <div className="b3-t"><i /></div>
                <div className="b3-l"><span>0</span><span>{t('landing.mac.bento.scaleMax')}</span></div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
