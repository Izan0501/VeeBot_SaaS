// Sección 3, Métricas (prototipo: sección `#analytics` de Main.dc.html). Encabezado, MacBook fija durante el
// recorrido y su cierre (`screens/macMetrics`) con el dashboard (sidebar nuevo, decisión 7) y, debajo, "Así puntúa"
// (`ScoreBlock`), que reemplazó al bento de cifras. El dashboard y "Así puntúa" van en chunks diferidos: el dashboard
// está oculto hasta que el motor lo revela (o, sin WebGL, se muestra plano con tamaño fijo).

import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import StageSlot from '../engine/StageSlot';
import { useReveal } from '../engine/useReveal';
import { afterLoadIdle } from '../engine/idle';
import { MAC_PIN_VH, MAC_TOUR_END } from '../screens/macMetrics';
import '../styles/tokens.css';
import '../styles/landing.css';
import '../styles/metrics.css';

const DashMac = lazy(() => import('../screens/DashMac'));
/** Si el chunk no llega (red cortada), el bloque se omite: un `lazy` que falla sin captura desmontaría toda la landing. */
const ScoreBlock = lazy(() => import('./ScoreBlock').catch(() => ({ default: () => <></> })));

export default function MetricsSection() {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);
  // "Así puntúa" se pide cuando la página terminó de cargar y el hilo está ocioso: está varias pantallas más abajo.
  const [score, setScore] = useState(false);
  useEffect(() => afterLoadIdle(() => setScore(true)), []);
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

        {/* "Así puntúa": chunk diferido. El hueco reserva su alto para que la página no cambie de largo al llegar. */}
        {score ? (
          <Suspense fallback={<div className="vwrap sc-ph" aria-hidden="true" />}>
            <ScoreBlock />
          </Suspense>
        ) : (
          <div className="vwrap sc-ph" aria-hidden="true" />
        )}
      </section>
    </div>
  );
}
