// Sección 4, Comparador (prototipo: sección `#comparator` de Main.dc.html). Encabezado y un iPhone fijo con la
// pantalla "Comparador Versus AI" entre las tarjetas de los dos candidatos. Mientras se recorre el tramo, la
// pantalla elige candidatos, analiza y muestra resultados, y entran las tarjetas y la barra de análisis (guion en
// `controllers/cmp`). Por debajo de 1100 px las tarjetas pasan debajo del teléfono. Los textos de la pantalla son los
// de `landing.mac.cmp` (la misma pantalla vive en la Mac).

import { Brain, ChevronRight, Swords, Target, Trophy, Zap, type LucideIcon } from 'lucide-react';
import { lazy, Suspense, useRef, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import SectionTag from './SectionTag';
import StageSlot from '../engine/StageSlot';
import { useReveal } from '../engine/useReveal';
import { CMP_PIN_VH, CMP_POSTER } from '../screens/cmpMetrics';
import { COMPARE_PAIR } from '../screens/sampleData';
import '../styles/tokens.css';
import '../styles/landing.css';
import '../styles/comparator.css';

const DashCompare = lazy(() => import('../screens/DashCompare'));

const STEP_ICONS: LucideIcon[] = [Brain, Target, Zap, Trophy];

/** Tarjeta de un candidato: anillo de score, nombre, habilidades y (en las tarjetas de los lados) sus ventajas. */
function CandidateCard({ side, win, points, style }: { side: 'a' | 'b'; win: boolean; points?: string[]; style?: CSSProperties }) {
  const { t } = useTranslation();
  const row = COMPARE_PAIR[side === 'a' ? 0 : 1];
  return (
    <div className="cc" data-side={side} data-w={String(win)} style={style}>
      <div className="cc-rec">{t('landing.cmp.recommended')}</div>
      <div className="cc-top">
        <div className="cc-ring">
          <svg viewBox="0 0 100 100" aria-hidden="true"><circle className="t" cx="50" cy="50" r="40" /><circle className="v" cx="50" cy="50" r="40" /></svg>
          <div><b>{row.score}</b><small>{t('landing.cmp.score')}</small></div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="cc-side">{points && <Target className="i" />}{t('landing.cmp.candidate', { side: side.toUpperCase() })}</div>
          <h3>{row.name}</h3>
          <p className="cc-r">{row.role}</p>
        </div>
      </div>
      <div className="cc-sk">{row.tags.map((k) => <span key={k}>{k}</span>)}</div>
      {points && <ul>{points.map((p) => <li key={p}><ChevronRight className="i" />{p}</li>)}</ul>}
    </div>
  );
}

export default function ComparatorSection() {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);
  const title = t('landing.cmp.title', { returnObjects: true }) as string[];
  const steps = t('landing.cmp.steps', { returnObjects: true }) as string[];
  const pointsA = t('landing.mac.cmp.winner.points', { returnObjects: true }) as string[];
  const pointsB = t('landing.mac.cmp.other.points', { returnObjects: true }) as string[];

  return (
    <div className="vb" ref={root}>
      <section id="comparator" className="cmp">
        <div className="vwrap cmp-head rv">
          <SectionTag kind="versus">{t('landing.cmp.eyebrow')}</SectionTag>
          <h2 className="cmp-h"><span>{title[0]}</span><span>{title[1]}</span></h2>
          <p className="lede">{t('landing.cmp.lede')}</p>
        </div>

        <StageSlot
          id="cmp"
          fov={24}
          pinned={{
            vh: CMP_PIN_VH,
            poster: CMP_POSTER,
            className: 'cmp-st',
            frameClass: 'cmp-ph',
            before: <div className="cmp-side"><CandidateCard side="a" win points={pointsA} /></div>,
            after: (
              <>
                <div className="cmp-side"><CandidateCard side="b" win={false} points={pointsB} /></div>
                <div className="cmp-bar" aria-hidden="true">
                  <div className="cmp-live"><i />{t('landing.cmp.live')}</div>
                  <div className="cmp-steps">
                    {steps.map((s, i) => {
                      const Icon = STEP_ICONS[i] ?? Brain;
                      return <span data-st="idle" key={i}><Icon className="i" />{s}</span>;
                    })}
                  </div>
                  <div className="cmp-win"><Trophy className="i" />{t('landing.cmp.wins', { name: t('landing.mac.cmp.winner.name') })}</div>
                </div>
              </>
            ),
          }}
        >
          <div className="pl pl-screen pl-phone" data-pl="cmp-screen" role="img" aria-label={t('landing.cmp.figure')}>
            <Suspense fallback={null}>
              <DashCompare />
            </Suspense>
            <div className="island" />
            <div className="pl-glare" />
          </div>
        </StageSlot>

        <div className="vwrap">
          <div className="cmp-mob">
            <CandidateCard side="a" win style={{ '--sv': COMPARE_PAIR[0].score / 100 } as CSSProperties} />
            <CandidateCard side="b" win={false} style={{ '--sv': COMPARE_PAIR[1].score / 100 } as CSSProperties} />
          </div>
          <div className="cmp-cta rv">
            <p>{t('landing.cmp.plan')}</p>
            <Link className="btn-s" to="/onboarding"><Swords className="i" />{t('landing.cmp.cta')}<ChevronRight className="i" /></Link>
          </div>
        </div>
      </section>
    </div>
  );
}
