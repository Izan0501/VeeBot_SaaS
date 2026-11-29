// Hero de la landing (prototipo: sección 1 de Main.dc.html). El texto es el elemento LCP: se pinta sin
// animación de entrada. A la derecha, la etapa 3D del iPhone con la pantalla de ingesta (DOM proyectado) y las
// tres hojas de CV que vuelan hacia él.

import { ArrowRight, CircleCheckBig } from 'lucide-react';
import { lazy, Suspense, type CSSProperties } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import StageSlot from '../engine/StageSlot';
import { SAMPLE_CANDIDATES } from '../screens/sampleData';
import '../styles/tokens.css';
import '../styles/landing.css';

/** La pantalla del teléfono va en un chunk aparte: está oculta hasta que el motor la revela (o, sin WebGL,
 *  se muestra plana con tamaño fijo), así que no hace falta para el primer render ni mueve el layout. */
const DashMock = lazy(() => import('../screens/DashMock'));

/** Renglones simulados de la hoja de CV (anchos del prototipo). */
const LINES = [['92%', '78%', '86%'], ['64%', '88%', '52%']];

export default function Hero() {
  const { t } = useTranslation();
  return (
    <div className="vb">
      <section id="hero" className="hero">
        <div className="vwrap hero-grid">
          <div>
            <h1 className="hero-t">
              <Trans i18nKey="landing.hero.title" components={{ br: <br />, acc: <span /> }} />
            </h1>
            <p className="hero-p">
              <Trans i18nKey="landing.hero.lede" components={{ strong: <strong /> }} />
            </p>
            <Link className="btn-p" to="/onboarding">
              {t('landing.hero.cta')} <ArrowRight className="i" />
            </Link>
            <ul className="trust">
              <li><b><CircleCheckBig className="i" /></b>{t('landing.hero.trustSetup')}</li>
              <li><b><CircleCheckBig className="i" /></b>{t('landing.hero.trustAi')}</li>
            </ul>
          </div>
          <div className="hero-st">
            <StageSlot id="hero" fov={24}>
              <div className="pl pl-screen pl-phone" data-pl="hero-screen" role="img" aria-label={t('landing.hero.phoneLabel')}>
                <Suspense fallback={null}>
                  <DashMock />
                </Suspense>
                <div className="island" />
                <div className="pl-glare" />
              </div>
              {SAMPLE_CANDIDATES.map((c, i) => (
                <div className="pl" data-pl={`cv${i}`} aria-hidden="true" key={c.name}>
                  <div className="cvp">
                    <b>{c.name}</b>
                    <small>{c.role}</small>
                    {LINES.map((row, r) => (
                      <span key={r} style={{ display: 'contents' }}>
                        <hr />
                        {row.map((w, k) => <i key={k} style={{ '--w': w } as CSSProperties} />)}
                      </span>
                    ))}
                    <em>PDF</em>
                  </div>
                </div>
              ))}
            </StageSlot>
          </div>
        </div>
        <div className="wave" aria-hidden="true">
          <svg viewBox="0 0 1200 120" preserveAspectRatio="none">
            <path d="M985.66,92.83C906.67,72,823.78,31,743.84,14.19c-82.26-17.34-168.06-16.33-250.45.39-57.84,11.73-114,31.07-172,41.86A600.21,600.21,0,0,1,0,27.35V120H1200V95.8C1132.19,118.92,1055.71,111.31,985.66,92.83Z" />
          </svg>
        </div>
      </section>
    </div>
  );
}
