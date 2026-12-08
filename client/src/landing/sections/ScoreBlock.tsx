// "Así puntúa" (prototipo: `#puntaje` de Main.dc.html): explica la rúbrica del puntaje bajo la Mac. Los niveles, las
// penalizaciones y la regla de las bandas son los del backend (rúbrica de `cv_scoring`, `domain/scoring.py` y los
// valores por defecto de `tenant_settings`: banda media de 20 puntos y descarte automático apagado).
//
// Va en un chunk diferido con sus propios textos en español: el JS inicial no tiene margen (M4) y esto queda bien
// abajo de la pantalla. El inglés viene en `en.json`, que ya es diferido. Los candidatos son los de la tabla de Data.

import { useRef, useState, type CSSProperties } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { useReveal } from '../engine/useReveal';
import es from '../i18n/score.es.json';
import { EXPORT_ROWS } from '../screens/sampleData';
import '../styles/score.css';

i18n.addResourceBundle('es', 'translation', { landing: { score: es } }, true, false);

/** Rango de cada nivel (0–100) y su ancho en la barra: los cortes de la rúbrica. */
const RANGES = ['0–25', '26–45', '46–70', '71–85', '86–100'];
const TICKS = [0, 25, 45, 70, 85, 100];
/** Ancho de la banda media: `medium_band_width` por defecto (los puntos por debajo del umbral). */
const MEDIUM_BAND = 20;
/**
 * Umbral inicial del control. Con 75 la banda de cada candidato coincide con la que muestran la tabla de Data y el
 * dashboard de la Mac (Ana, con 72, queda en "medio"); el valor por defecto de un tenant es 70 y cada uno lo ajusta.
 */
const DEFAULT_THRESHOLD = 75;

type Tier = 'hi' | 'mid' | 'lo';
/** Misma regla que `domain/scoring.py → fit_tier`. */
const tierOf = (score: number, threshold: number): Tier => (score >= threshold ? 'hi' : score >= threshold - MEDIUM_BAND ? 'mid' : 'lo');

export default function ScoreBlock() {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);
  const [threshold, setThreshold] = useState(DEFAULT_THRESHOLD);
  const [auto, setAuto] = useState(false);

  const levels = t('landing.score.levels', { returnObjects: true }) as { name: string; text: string }[];
  const penalties = t('landing.score.penalties.items', { returnObjects: true }) as { value: string; text: string }[];
  const people = EXPORT_ROWS.map((r) => ({ ...r, tier: tierOf(r.score, threshold) }));

  return (
    <div id="puntaje" className="vwrap sc-sec" ref={root}>
      <div className="sc-head rv">
        <h2 className="h2"><Trans i18nKey="landing.score.title" components={{ acc: <span className="acc" /> }} /></h2>
        <p className="lede"><Trans i18nKey="landing.score.lede" components={{ strong: <strong /> }} /></p>
      </div>

      <div className="rv">
        <div className="sc-track" style={{ '--th': threshold } as CSSProperties}>
          <div className="sc-bar" aria-hidden="true"><i /><i /><i /><i /><i /></div>
          {people.map((p) => (
            <div className="sc-mk" data-t={p.tier} style={{ left: `${p.score}%` }} title={p.name} aria-hidden="true" key={p.id}>
              <span>{p.name.charAt(0)}</span>
            </div>
          ))}
          <div className="sc-th" aria-hidden="true" />
        </div>
        <div className="sc-ticks" aria-hidden="true">
          {TICKS.map((n) => <span style={{ left: `${n}%` }} key={n}>{n}</span>)}
        </div>
        <div className="sc-levels">
          {levels.map((l, i) => (
            <div key={i}>
              <b>{l.name}<small>{RANGES[i]}</small></b>
              <p>{l.text}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="sc-grid rv">
        <div className="sc-card">
          <h3>{t('landing.score.decide.title')}</h3>
          <label className="sc-lab" htmlFor="sc-umbral">{t('landing.score.decide.label')} <b>{threshold}</b></label>
          <input id="sc-umbral" type="range" min={40} max={90} step={1} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} />
          <label className="sc-chk"><input type="checkbox" checked={auto} onChange={() => setAuto((a) => !a)} />{t('landing.score.decide.auto')}</label>
          <ul className="sc-list">
            {people.map((p) => {
              const out = p.tier === 'lo' && auto;
              const chip = out ? 'out' : p.tier;
              return (
                <li key={p.id}>
                  <b>{p.score}</b>
                  <span>{p.name}</span>
                  <em data-t={chip}>{t(`landing.score.decide.status.${chip}`)}</em>
                </li>
              );
            })}
          </ul>
          <small>{t('landing.score.decide.note')}</small>
        </div>
        <div className="sc-pen">
          <h3>{t('landing.score.penalties.title')}</h3>
          {penalties.map((p, i) => (
            <div key={i}>
              <b className={i === penalties.length - 1 ? 's' : undefined}>{p.value}</b>
              <p>{p.text}</p>
            </div>
          ))}
          <p><Trans i18nKey="landing.score.penalties.outro" components={{ strong: <strong /> }} /></p>
        </div>
      </div>
    </div>
  );
}
