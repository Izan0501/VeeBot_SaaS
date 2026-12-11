// Sección 2, Data Intelligence (prototipo: sección `#data` de Main.dc.html). Mientras se recorre el tramo fijo,
// la tabla de candidatos del dashboard se reacomoda en una hoja de Excel (--p) y la hoja se pliega en un archivo
// CSV (--q). Es una ilustración: el bloque tiene role="img" con su descripción, y el texto de la izquierda
// cuenta lo mismo para lectores de pantalla.

import { ArrowRight, Check, FileSpreadsheet } from 'lucide-react';
import { useCallback, useRef, type CSSProperties } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { usePinProgress } from '../engine/usePinProgress';
import { seg, sm } from '../engine/math';
import { EXPORT_ROWS, type Band } from '../screens/sampleData';
import SectionTag from './SectionTag';
import '../styles/tokens.css';
import '../styles/landing.css';
import '../styles/data.css';

/** Colores por banda de score: fondo, borde y texto de la píldora; color de la barra. */
const PAL: Record<Band, { pb: string; pl: string; tc: string; bar: string }> = {
  hi: { pb: 'var(--accent-soft)', pl: 'var(--accent-line)', tc: 'var(--accent)', bar: 'var(--accent)' },
  mid: { pb: 'var(--amber-soft)', pl: 'var(--amber-line)', tc: 'var(--amber)', bar: 'var(--amber-fill)' },
  lo: { pb: 'var(--surface2)', pl: 'var(--line)', tc: 'var(--ink3)', bar: 'var(--ink3)' },
};
/** Columnas de la hoja (x y ancho en % del ancho de la tarjeta, letra) y encabezados de la fila 1. */
const COLS: [number, number, string][] = [[5, 7, 'A'], [12, 22, 'B'], [34, 24, 'C'], [58, 7, 'D'], [65, 16, 'E'], [81, 12, 'F'], [93, 7, 'G']];
const HEAD_X = [5.6, 12.6, 34.6, 58.8, 65.6, 81.6, 93.6];
/** Progreso del tramo que muestra `?poster=1`. */
const POSTER = 0.46;

type Vars = CSSProperties & Record<`--${string}`, string | number>;

export default function DataSection() {
  const { t } = useTranslation();
  const pin = useRef<HTMLDivElement>(null);
  const mp = useRef<HTMLDivElement>(null);
  const last = useRef({ p: '', q: '' });

  // Prototipo (tickMorph): --p avanza entre 6 % y 52 % del tramo; --q, con smoothstep, entre 60 % y 92 %.
  const apply = useCallback((progress: number) => {
    const el = mp.current;
    if (!el) return;
    const p = seg(progress, 0.06, 0.52).toFixed(4);
    const q = sm(seg(progress, 0.6, 0.92)).toFixed(4);
    if (p !== last.current.p) el.style.setProperty('--p', (last.current.p = p));
    if (q !== last.current.q) el.style.setProperty('--q', (last.current.q = q));
  }, []);
  usePinProgress('data', pin, apply, POSTER);

  const heads = t('landing.data.sheetHeads', { returnObjects: true }) as string[];
  const status = (band: Band) => t(`landing.data.status.${band}`);

  return (
    <div className="vb">
      <section id="data" className="data">
        <div className="vwrap data-g">
          <div className="data-t">
            <SectionTag kind="data">{t('landing.data.eyebrow')}</SectionTag>
            <h2 className="h2"><Trans i18nKey="landing.data.title" components={{ em: <span /> }} /></h2>
            <p className="lede"><Trans i18nKey="landing.data.lede" components={{ strong: <strong /> }} /></p>
            <ul className="ck">
              {(t('landing.data.points', { returnObjects: true }) as string[]).map((item) => (
                <li key={item}><b><Check className="i" /></b>{item}</li>
              ))}
            </ul>
            <Link className="lnk-x" to="/onboarding">{t('landing.data.link')} <ArrowRight className="i" /></Link>
          </div>

          <div className="mp-pin" ref={pin}>
            <div className="mp-st">
              <div className="mp" ref={mp} role="img" aria-label={t('landing.data.figure')}>
                <div className="fl-back b" />
                <div className="fl-back a" />
                <div className="mp-card" aria-hidden="true">
                  {/* Tabla del dashboard */}
                  <div className="mp-a">
                    <div className="mp-h">
                      {(t('landing.data.tableHeads', { returnObjects: true }) as string[]).map((h, i) => (
                        <span key={h} style={{ left: `${[3, 44, 62.5, 86.4][i]}cqw` }}>{h}</span>
                      ))}
                    </div>
                    {EXPORT_ROWS.map((r, i) => (
                      <div className="mp-ra" style={{ top: 44 + 72 * i }} key={r.id}>
                        <div className="mp-av">{r.name.charAt(0)}</div>
                        <div className="mp-bar" style={{ '--s': `${r.score}%`, '--c': PAL[r.band].bar } as Vars}><i /></div>
                        <div className="mp-pill" style={{ '--pb': PAL[r.band].pb, '--pl': PAL[r.band].pl } as Vars} />
                        <div className="mp-date" />
                      </div>
                    ))}
                  </div>
                  {/* Hoja de Excel */}
                  <div className="mp-b">
                    <div className="mx-rb"><FileSpreadsheet className="i" />{t('landing.data.file')} <small>Excel</small></div>
                    <div className="mx-hd" />
                    {COLS.map(([x, w, l]) => (
                      <span key={l} style={{ display: 'contents' }}>
                        <div className="mx-col" style={{ left: `${x}cqw`, width: `${w}cqw` }}>{l}</div>
                        <div className="mx-gv" style={{ left: `${x}cqw` }} />
                      </span>
                    ))}
                    {[0, 1, 2, 3, 4, 5, 6].map((i) => (
                      <span key={i} style={{ display: 'contents' }}>
                        <div className="mx-row" style={{ top: 66 + 26 * i }}>{i + 1}</div>
                        <div className="mx-gh" style={{ top: 92 + 26 * i }} />
                      </span>
                    ))}
                    {HEAD_X.map((x, i) => (
                      <span key={x} className="mc-x mc-xh" style={{ '--x1': x, '--y1': 72 } as Vars}>{heads[i]}</span>
                    ))}
                    {EXPORT_ROWS.map((r, i) => (
                      <span key={r.id} style={{ display: 'contents' }}>
                        <span className="mc-x" style={{ '--x1': 5.6, '--y1': 98 + 26 * i } as Vars}>{r.id}</span>
                        <span className="mc-x" style={{ '--x1': 93.6, '--y1': 98 + 26 * i } as Vars}>{r.skills}</span>
                      </span>
                    ))}
                    <div className="mx-sel" />
                    <div className="mx-tab"><span>veebot_export</span></div>
                  </div>
                  {/* Textos que viajan de la tabla a la hoja */}
                  {EXPORT_ROWS.map((r, i) => {
                    const top = 44 + 72 * i;
                    const y1 = 98 + 26 * i;
                    const d = (i * 0.06).toFixed(2);
                    const move = (x0: number, y0: number, x1: number, z0: number, extra: Vars = {}): Vars => ({ '--d': d, '--x0': x0, '--y0': y0, '--x1': x1, '--y1': y1, '--z0': z0, '--z1': 0.82, ...extra });
                    return (
                      <span key={r.id} style={{ display: 'contents' }}>
                        <span className="mc-t" style={move(12.5, top + 15, 12.6, 1.02, { '--w0': 700 })}>{r.name}</span>
                        <span className="mc-t" style={move(12.5, top + 39, 34.6, 0.84, { '--c0': 'var(--ink2)' })}>{r.role}</span>
                        <span className="mc-t" style={move(44, top + 19, 58.8, 0.9, { '--w0': 700, '--c0': PAL[r.band].tc })}>{r.score}<span className="mc-u">% Match</span></span>
                        <span className="mc-t" style={move(64.2, top + 28, 65.6, 0.76, { '--w0': 600, '--c0': PAL[r.band].tc })}>{status(r.band)}</span>
                        <span className="mc-t" style={move(87.2, top + 28, 81.6, 0.78, { '--c0': 'var(--ink3)' })}>{r.date}</span>
                      </span>
                    );
                  })}
                </div>
                <div className="fl-ear" aria-hidden="true" />
                <div className="fl-tag" aria-hidden="true"><b>CSV</b><small>{t('landing.data.file')}</small></div>
                <div className="mp-chip" aria-hidden="true">
                  <span><FileSpreadsheet className="i" /></span>
                  <div><p>{t('landing.data.chipLabel')}</p><b>Candidates.csv</b></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
