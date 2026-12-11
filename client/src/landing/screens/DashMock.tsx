// Dashboard de muestra dentro del iPhone del hero (prototipo: Dashboard.dc.html con embed="phone", pantallas
// Importar y Candidatos). Es decorativo: el contenedor del teléfono tiene role="img" y este árbol es `inert`
// (ni foco ni lectura de lector de pantalla), así que no lleva encabezados ni botones reales.
//
// El estado lo dicta la línea de tiempo de la ingesta. Las posiciones que necesita (dónde está la cola, el
// botón y cuánto mide la lista de candidatos) se miden al montar, al cargar las fuentes y al cambiar de
// idioma; nunca por cuadro.

import { ArrowRight, ArrowUpRight, Bot, ChartColumn, Check, ChevronDown, CircleCheckBig, CloudUpload, Cpu, Database, FileText, FileUp, Filter, Menu, Search, Shield, Sparkle, Target, Trash2, User, X } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { ingestTimeline } from '../ingest/timeline';
import '../styles/dash.css';
import { SAMPLE_CANDIDATES } from './sampleData';


const band = (score: number): 'hi' | 'mid' | 'lo' => (score >= 80 ? 'hi' : score >= 50 ? 'mid' : 'lo');

interface Metrics {
  /** Desplazamiento hasta la cola de procesamiento (pantalla Importar). */
  queueY: number;
  /** Desplazamiento máximo de la pantalla Candidatos. */
  candsY: number;
  /** Posición vertical del indicador de toque sobre el botón «Iniciar análisis». */
  tapTop: number;
}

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

function measure(dash: HTMLElement): Metrics {
  const q = <T extends HTMLElement>(sel: string) => dash.querySelector<T>(sel)!;
  const prevScreen = dash.dataset.screen;
  const prevUp = dash.dataset.up;
  dash.dataset.measure = '';
  // Fase 1, pantalla Importar: cola y botón (el toque ocurre con el scroll ya en la cola).
  dash.dataset.screen = 'import';
  dash.dataset.up = 'off';
  const inner = q('.scroll-in');
  const queueY = Math.max(0, offsetWithin(q('.queue'), inner) - 24);
  const btn = q('.q-go');
  const tapTop = offsetWithin(btn, dash) - queueY + btn.offsetHeight / 2 - 22;
  // Fase 2, pantalla Candidatos (con su encabezado, que achica el área de scroll).
  dash.dataset.screen = 'candidates';
  const candsY = Math.max(0, q('.scr[data-s=candidates]').offsetHeight - q('.scroll').clientHeight);
  delete dash.dataset.measure;
  dash.dataset.screen = prevScreen;
  dash.dataset.up = prevUp;
  return { queueY, candsY, tapTop };
}

export default function DashMock() {
  const { t, i18n } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const snap = useSyncExternalStore(ingestTimeline.subscribe, ingestTimeline.getSnapshot);
  const [m, setM] = useState<Metrics>({ queueY: 0, candsY: 0, tapTop: 0 });
  const s = snap.state;

  // La línea de tiempo corre mientras el teléfono esté a la vista.
  useEffect(() => (root.current ? ingestTimeline.attach(root.current) : undefined), []);

  // Mediciones: después del primer cuadro (la pantalla está oculta hasta que el motor la revela, así que no
  // hacen falta para pintar y no alargan el render inicial), al cambiar de idioma y cuando cargan las fuentes.
  useEffect(() => {
    let alive = true;
    const run = () => alive && root.current && setM(measure(root.current));
    const raf = requestAnimationFrame(run);
    void document.fonts?.ready.then(run);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [i18n.language]);

  // Scroll interno: en vivo, la transición CSS hace el recorrido; congelada, se ubica en la fracción exacta.
  const target = s.leg === 'queue' ? m.queueY : s.leg === 'cands' ? m.candsY : 0;
  const smooth = (x: number) => x * x * (3 - 2 * x);
  const y = snap.live ? target : target * smooth(s.frac);
  const duration = snap.live ? (s.leg === 'queue' ? 1.1 : s.leg === 'cands' ? 5 : 0) : 0;
  const innerStyle: CSSProperties = { transform: `translate3d(0, ${-y.toFixed(1)}px, 0)`, transitionDuration: `${duration}s` };

  const stats = [
    { k: 'a', Icon: User, trend: t('landing.phone.stats.activeBase'), value: '3', label: t('landing.phone.stats.total') },
    { k: 'b', Icon: ChartColumn, trend: t('landing.phone.stats.matchOver'), value: '3', label: t('landing.phone.stats.top') },
    { k: 'c', Icon: Target, trend: t('landing.phone.stats.avgScore'), value: '91%', label: t('landing.phone.stats.quality') },
    { k: 'd', Icon: Filter, trend: t('landing.phone.stats.scoreUnder'), value: '0', label: t('landing.phone.stats.lowFit') },
  ];

  return (
    <div
      ref={root}
      className="dash"
      data-embed="phone"
      data-screen={s.screen}
      data-drag={s.drag ? 'on' : 'off'}
      data-files={String(s.files)}
      data-up={s.up ? 'on' : 'off'}
      data-press={s.press ? 'on' : 'off'}
      data-tap={s.tap ? 'on' : 'off'}
      data-toast={s.toast ? 'on' : 'off'}
      style={{ '--prog': s.prog } as CSSProperties}
      inert
    >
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
          <div className="scroll-in" style={innerStyle}>
            <div className="scr" data-s="import">
              <div className="wrap">
                <div className="page-head">
                  <div className="page-ic"><Database className="i" /></div>
                  <p className="page-t"><Trans i18nKey="landing.phone.import.title" components={{ acc: <span className="acc" /> }} /></p>
                  <p className="page-p">{t('landing.phone.import.lede')}</p>
                </div>
                <div className="imp-grid">
                  <div className="drop">
                    <div className="drop-ic"><CloudUpload className="i" /></div>
                    <p className="drop-h">{t('landing.phone.import.dropTitle')}</p>
                    <p className="drop-p"><Trans i18nKey="landing.phone.import.dropText" components={{ lnk: <span className="linkb" /> }} /></p>
                    <div className="drop-tags">
                      <span><CircleCheckBig className="i" style={{ color: 'var(--accent)' }} /> {t('landing.phone.import.tagPdf')}</span>
                      <span><Cpu className="i" style={{ color: 'var(--warm)' }} /> {t('landing.phone.import.tagOcr')}</span>
                      <span><Shield className="i" style={{ color: 'var(--ink2)' }} /> {t('landing.phone.import.tagSecure')}</span>
                    </div>
                  </div>
                  <div className="queue">
                    <p className="queue-h"><span>{t('landing.phone.import.queue')}</span><span className="queue-n">{t('landing.phone.import.files', { count: s.files })}</span></p>
                    <div className="q-list">
                      <div className="q-empty"><FileUp className="i" /><p><Trans i18nKey="landing.phone.import.empty" components={{ br: <br /> }} /></p></div>
                      {SAMPLE_CANDIDATES.map((c) => (
                        <div className="q-f" key={c.file}>
                          <div className="q-f-l">
                            <div className="q-f-ic"><FileText className="i" /></div>
                            <div style={{ minWidth: 0 }}><p className="q-f-n">{c.file}</p><p className="q-f-s">{c.size}</p></div>
                          </div>
                          <span className="q-x"><X className="i" /></span>
                        </div>
                      ))}
                    </div>
                    <div className="q-foot">
                      <span className="q-go"><Sparkle className="i" /> {t('landing.phone.import.start')}</span>
                      <div className="q-prog">
                        <div className="q-prog-t"><span>{t('landing.phone.import.processing')}</span><span>{s.prog}%</span></div>
                        <div className="q-bar"><i /></div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="scr" data-s="candidates">
              <div className="cand">
                <div className="stats">
                  {stats.map(({ k, Icon, trend, value, label }) => (
                    <div className="st-c" key={k}>
                      <div className="st-top"><div className={`st-ic ${k}`}><Icon className="i" /></div><div className="st-tr"><ArrowUpRight className="i" />{trend}</div></div>
                      <p className="st-v">{value}</p>
                      <p className="st-l">{label}</p>
                    </div>
                  ))}
                </div>
                <div className="bar-ctl">
                  <div className="srch"><Search className="i" /><span className="srch-in">{t('landing.phone.cands.search')}</span></div>
                  <span className="fil"><span><Filter className="i" />{t('landing.phone.cands.sort')}</span><ChevronDown className="i" /></span>
                </div>
                <div className="mcs">
                  {SAMPLE_CANDIDATES.map((c) => (
                    <div className="mc" data-b={band(c.score)} style={{ '--s': `${c.score}%` } as CSSProperties} key={c.name}>
                      <div className="mc-top-bar" />
                      <div className="mc-h">
                        <div className="mc-w"><div className="mc-av">{c.name.charAt(0)}</div><div style={{ minWidth: 0 }}><p className="mc-n">{c.name}</p><p className="mc-r">{c.role}</p></div></div>
                        <span className="badge" data-k="hi">{t('landing.phone.cands.high')}</span>
                      </div>
                      <div className="mc-s">
                        <div className="mc-s-h"><span><Sparkle className="i" /> {t('landing.phone.cands.match')}</span><b>{c.score}%</b></div>
                        <div className="c-bar"><i /></div>
                      </div>
                      <div className="mc-a">
                        <span className="mc-go">{t('landing.phone.cands.interview')} <ArrowRight className="i" /></span>
                        <span className="mc-del"><Trash2 className="i" /></span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="foot-chip"><span>{t('landing.phone.cands.footer', { count: SAMPLE_CANDIDATES.length })}</span></div>
              </div>
            </div>
          </div>
        </div>
        <div className="fab"><Bot className="i" /></div>
      </div>
      <div className="toast"><span className="toast-ic"><Check className="i" /></span><span>{t('landing.phone.toast', { count: SAMPLE_CANDIDATES.length })}</span></div>
      <div className="tap" style={{ top: m.tapTop }} />
    </div>
  );
}
