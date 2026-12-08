// Dashboard de muestra dentro de la MacBook de Métricas (prototipo: Dashboard.dc.html con embed="mac"): sidebar
// nuevo y las pantallas Candidatos (tabla), Analíticas, Digital Twin y Comparador. Es decorativo: el contenedor
// tiene role="img" y este árbol es `inert`.
//
// Cada pantalla es una capa; el controlador 3D decide según el progreso cuál se ve y cómo se mueve. Lo que hay
// que medir y buscar en el DOM se resuelve acá, fuera del loop (contrato en `macMetrics`).

import { ArrowUpRight, Award, Bot, Brain, ChartColumn, ChartPie, ChevronDown, CircleAlert, CircleCheckBig, CloudUpload, Download, Fingerprint, Funnel, LifeBuoy, LoaderCircle, LogOut, Mail, Moon, PanelLeft, Radio, Search, Send, Settings, Sparkle, Sun, Swords, Target, Trash2, TrendingUp, Trophy, User, Users, X, Zap, type LucideIcon } from 'lucide-react';
import { Fragment, useEffect, useRef, type CSSProperties } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { wake } from '../engine/FrameDriver';
import { MAC_DATA as D } from './dashData';
import { MAC_SCREENS, macMetrics, type MacDom, type MacScreen } from './macMetrics';
import '../styles/dash.css';
import '../styles/dash-mac.css';

type Vars = CSSProperties & Record<`--${string}`, string | number>;

const GROUPS: { key: string; items: [string, LucideIcon, string][] }[] = [
  { key: 'dashboard', items: [['import', CloudUpload, 'import'], ['candidates', Users, 'candidates'], ['export', Download, 'export'], ['analytics', ChartColumn, 'analytics']] },
  { key: 'tools', items: [['twin', Bot, 'twin'], ['compare', Swords, 'compare'], ['emails', Mail, 'emails'], ['settings', Settings, 'settings']] },
  { key: 'support', items: [['help', LifeBuoy, 'help'], ['support', Mail, 'support']] },
];

/** Junta los elementos que anima el controlador y mide cuánto desborda cada pantalla (todas están maquetadas). */
function collect(root: HTMLElement): { dom: MacDom; scroll: Record<MacScreen, number> } {
  const scroll = { ...macMetrics.scroll };
  const screens = {} as MacDom['screens'];
  for (const s of MAC_SCREENS) {
    const layer = root.querySelector<HTMLElement>(`.mscr[data-s=${s}]`)!;
    const view = layer.querySelector<HTMLElement>('.mscr-view')!;
    const body = layer.querySelector<HTMLElement>('.mscr-in')!;
    screens[s] = { layer, body };
    scroll[s] = Math.max(0, body.offsetHeight - view.clientHeight);
  }
  const thread = root.querySelector<HTMLElement>('.tw-msgs')!;
  const pad = getComputedStyle(thread);
  const top = parseFloat(pad.paddingTop);
  const chatRoom = thread.clientHeight - top - parseFloat(pad.paddingBottom);
  // `offsetTop` y `offsetHeight` ignoran los transforms: se puede volver a medir a mitad del recorrido.
  const chat = [...thread.querySelectorAll<HTMLElement>('.ms')].map((el) => ({ el, words: [...el.querySelectorAll<HTMLElement>('[data-w]')], end: el.offsetTop + el.offsetHeight - top }));
  return { dom: { root, screens, chat, chatRoom, results: [...root.querySelectorAll<HTMLElement>('.rc, .vd')] }, scroll };
}

export default function DashMac() {
  const { t, i18n } = useTranslation();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const run = () => {
      if (!alive || !root.current) return;
      Object.assign(macMetrics, collect(root.current));
      macMetrics.version++;
      wake();
    };
    const raf = requestAnimationFrame(run);
    void document.fonts?.ready.then(run);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      macMetrics.dom = null;
    };
  }, [i18n.language]);

  const status = (band: string) => t(`landing.data.status.${band}`);
  const twin = D.twins.find((c) => c.id === D.twinOn)!;

  return (
    <div ref={root} className="dash" data-embed="mac" data-screen="candidates" data-plan="agency" data-cmp="4" inert>
      <div className="side">
        <div className="side-top">
          <img className="side-logo" src="/Favicon.png" alt="" width={34} height={34} />
          <div className="side-id">
            <span className="side-co">VeeBot.ai</span>
            <span className="side-sub">AI Recruiter · Agency</span>
          </div>
          <span className="side-btn"><PanelLeft className="i" /></span>
        </div>
        <div className="side-nav">
          {GROUPS.map((g) => (
            <div className="side-group" key={g.key}>
              <p className="side-label">{t(`landing.mac.side.groups.${g.key}`)}</p>
              {g.items.map(([id, Icon, key]) => (
                <span className="nv" data-to={id} key={id}>
                  <Icon className="i" />
                  <span className="nv-txt">{t(`landing.mac.side.items.${key}`)}</span>
                  {id === 'candidates' && <span className="nv-n">{D.total}</span>}
                </span>
              ))}
            </div>
          ))}
        </div>
        <div className="side-foot">
          <div className="side-user">
            <div className="side-av">M</div>
            <div className="side-who">
              <span className="side-name">Marina Sosa</span>
              <span className="side-mail">marina@example.com</span>
            </div>
            <div className="side-acts">
              <span className="side-btn side-theme"><Sun className="i sun" /><Moon className="i moon" /></span>
              <span className="side-btn"><LogOut className="i" /></span>
            </div>
          </div>
        </div>
      </div>

      <div className="main">
        <div className="mstack">
          {/* Candidatos: encabezado y botón flotante son parte de su capa */}
          <div className="mscr" data-s="candidates">
            <div className="dh">
              <div>
                <p className="dh-t">Talent Hub</p>
                <p className="dh-s">VeeBot.ai</p>
              </div>
              <span className="dh-b"><Trash2 className="i" /></span>
            </div>
            <div className="mscr-view"><div className="mscr-in">
              <div className="cand">
                <div className="stats">
                  {[
                    { k: 'a', Icon: User, trend: 'activeBase', value: D.total, label: 'total' },
                    { k: 'b', Icon: ChartColumn, trend: 'matchOver', value: D.top, label: 'top' },
                    { k: 'c', Icon: Target, trend: 'avgScore', value: `${D.avg}%`, label: 'quality' },
                    { k: 'd', Icon: Funnel, trend: 'scoreUnder', value: D.low, label: 'lowFit' },
                  ].map(({ k, Icon, trend, value, label }) => (
                    <div className="st-c" key={k}>
                      <div className="st-top"><div className={`st-ic ${k}`}><Icon className="i" /></div><div className="st-tr"><ArrowUpRight className="i" />{t(`landing.phone.stats.${trend}`)}</div></div>
                      <p className="st-v">{value}</p>
                      <p className="st-l">{t(`landing.phone.stats.${label}`)}</p>
                    </div>
                  ))}
                </div>
                <div className="bar-ctl">
                  <div className="srch"><Search className="i" /><span className="srch-in">{t('landing.phone.cands.search')}</span></div>
                  <span className="fil"><span><Funnel className="i" />{t('landing.phone.cands.sort')}</span><ChevronDown className="i" /></span>
                </div>
                <div className="tbl-w">
                  <table className="tbl">
                    <thead>
                      <tr>{(t('landing.mac.table', { returnObjects: true }) as string[]).map((h) => <th key={h}>{h}</th>)}</tr>
                    </thead>
                    <tbody>
                      {D.rows.map((c) => (
                        <tr key={c.id}>
                          <td><div className="c-who"><div className="c-av" data-top={String(c.score > 85)}>{c.name.charAt(0)}<span className="c-star"><Sparkle className="i" /></span></div><div><p className="c-n">{c.name}</p><p className="c-r">{c.role}</p></div></div></td>
                          <td><div className="c-sc" data-b={c.band} style={{ '--s': `${c.score}%` } as Vars}><b>{c.score}% Match</b><div className="c-bar"><i /></div></div></td>
                          <td><span className="badge" data-k={c.band}>{status(c.band)}</span></td>
                          <td><span className="c-date">{c.date}</span></td>
                          <td><div className="c-acts"><span className="c-act a"><Mail className="i" /></span><span className="c-act b"><X className="i" /></span><span className="c-sep" /><span className="c-act c"><Trash2 className="i" /></span></div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="foot-chip"><span>{t('landing.phone.cands.footer', { count: D.total })}</span></div>
              </div>
            </div></div>
            <div className="fab"><Bot className="i" /></div>
          </div>

          {/* Analíticas */}
          <div className="mscr" data-s="analytics">
            <div className="mscr-view"><div className="mscr-in">
              <div className="an">
                <div className="an-h">
                  <div><p className="an-t"><Trans i18nKey="landing.mac.an.title" components={{ acc: <span className="acc" /> }} /></p><p>{t('landing.mac.an.lede')}</p></div>
                  <div className="seg">{(t('landing.mac.an.ranges', { returnObjects: true }) as string[]).map((r, i) => <span key={r} data-on={String(i === 1)}>{r}</span>)}</div>
                </div>
                <div className="kpis">
                  {[
                    { Icon: Users, bg: '#0B7A75', value: D.total },
                    { Icon: Target, bg: '#1C4250', value: `${D.avg}%` },
                    { Icon: Award, bg: '#107C41', value: D.top70 },
                    { Icon: Zap, bg: '#C2531A', value: `${D.eff}%` },
                  ].map(({ Icon, bg, value }, i) => (
                    <div className="kpi" key={bg}>
                      <div className="kpi-ic" style={{ background: bg }}><Icon className="i" /></div>
                      <p className="kpi-l">{(t('landing.mac.an.kpis', { returnObjects: true }) as string[])[i]}</p>
                      <p className="kpi-v">{value}</p>
                      <span className="kpi-t"><ArrowUpRight className="i" />{(t('landing.mac.an.kpiTrends', { returnObjects: true }) as string[])[i]}</span>
                    </div>
                  ))}
                </div>
                <div className="exec">
                  <div className="exec-ic"><Brain className="i" /></div>
                  <div style={{ flex: 1 }}>
                    <p className="exec-t"><Sparkle className="i" /> Executive AI Summary</p>
                    <p>{t('landing.mac.an.summary', { total: D.total, avg: D.avg, top: D.top70 })}</p>
                  </div>
                  <span className="exec-b"><Download className="i" /> {t('landing.mac.an.report')}</span>
                </div>
                <div className="an-g">
                  <div className="pan">
                    <p className="pan-t"><TrendingUp className="i" /> {t('landing.mac.an.trend')}</p>
                    <p className="pan-s">{t('landing.mac.an.trendSub')}</p>
                    <svg className="chart" viewBox="0 0 640 240">
                      {[20, 80, 140, 200].map((y) => <line key={y} className="gl" x1="0" x2="640" y1={y} y2={y} />)}
                      <path className="ar" d={D.areaD} />
                      <path className="ln" d={D.lineD} />
                      {D.points.map((p) => (
                        <g key={p.x}><circle className="dt" cx={p.x} cy={p.y} r="5" /><text x={p.x} y="228" textAnchor="middle">{p.day}</text></g>
                      ))}
                    </svg>
                  </div>
                  <div className="pan">
                    <p className="pan-t"><ChartPie className="i" /> {t('landing.mac.an.roles')}</p>
                    <p className="pan-s">{t('landing.mac.an.rolesSub', { count: D.total })}</p>
                    <div className="donut">
                      <svg width="168" height="168" viewBox="0 0 168 168" style={{ transform: 'rotate(-90deg)' }}>
                        {D.roles.map((r) => <circle key={r.name} cx="84" cy="84" r="66" fill="none" strokeWidth="26" stroke={r.color} style={{ strokeDasharray: r.dash, strokeDashoffset: r.off }} />)}
                      </svg>
                      <ul className="leg">{D.roles.map((r) => <li key={r.name} style={{ '--c': r.color } as Vars}><i />{r.name}<b>{r.value}</b></li>)}</ul>
                    </div>
                  </div>
                </div>
                <div className="an-g2">
                  <div className="pan">
                    <p className="pan-t"><ChartColumn className="i" /> {t('landing.mac.an.quality')}</p>
                    <p className="pan-s">{t('landing.mac.an.qualitySub', { count: D.top70 })}</p>
                    <div className="qbars">{D.dist.map((d) => <div className="qb" key={d.color} style={{ '--h': `${d.h}%`, '--c': d.color } as Vars}>{d.count}<i /></div>)}</div>
                    <div className="qlbl">{(t('landing.mac.an.bands', { returnObjects: true }) as string[]).map((b) => <span key={b}>{b}</span>)}</div>
                  </div>
                  <div className="pan">
                    <p className="pan-t"><Fingerprint className="i" /> {t('landing.mac.an.skills')}</p>
                    <p className="pan-s">{t('landing.mac.an.skillsSub')}</p>
                    <div className="sk">{D.skills.map((s) => <div key={s.name}><div className="sk-r"><span>{s.name}</span><span>{s.count}</span></div><div className="sk-b" style={{ '--w': `${s.w}%` } as Vars}><i /></div></div>)}</div>
                  </div>
                </div>
              </div>
            </div></div>
          </div>

          {/* Digital Twin */}
          <div className="mscr" data-s="twin">
            <div className="mscr-view"><div className="mscr-in">
              <div className="tw">
                <div className="tw-l">
                  <div className="tw-h">
                    <p className="tw-t"><span>Digital<span className="acc">Twins</span></span><span className="tw-tag">PRO</span></p>
                    <p>{t('landing.mac.twin.ready', { count: D.twins.length })}</p>
                    <div className="tw-q"><Search className="i" /><span className="tw-qi">{t('landing.mac.twin.filter')}</span></div>
                  </div>
                  <div className="tw-list">
                    {D.twins.map((c) => (
                      <span className="tw-c" data-on={String(c.id === D.twinOn)} key={c.id}>
                        <span className="tw-av">{c.name.charAt(0)}</span>
                        <span><span className="tw-n">{c.name}</span><br /><span className="tw-st">Ready</span></span>
                      </span>
                    ))}
                  </div>
                </div>
                <div className="tw-r">
                  <div className="tw-top">
                    <div className="tw-tav">{twin.name.charAt(0)}</div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="tw-tn">{twin.name} <span className="tw-act">AI Twin Active</span></div>
                      <div className="tw-sub"><Radio className="i" /> {t('landing.mac.twin.access')}</div>
                    </div>
                    <span className="dh-b"><Trash2 className="i" /></span>
                  </div>
                  <div className="tw-msgs">
                    {(['q1', 'a1', 'q2', 'a2'] as const).map((k) => (
                      <div className="ms" data-r={k.startsWith('q') ? 'u' : 'a'} key={k}>
                        <div className="ms-av">{k.startsWith('q') ? <User className="i" /> : <Bot className="i" />}</div>
                        <div className="ms-b">
                          {k.startsWith('q') ? t(`landing.mac.twin.${k}`) : t(`landing.mac.twin.${k}`).split(' ').map((word, i) => <Fragment key={i}><span data-w="">{word}</span>{' '}</Fragment>)}
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="tw-in"><div><span className="tw-ii">{t('landing.mac.twin.input')}</span><span className="tw-send"><Send className="i" /></span></div></div>
                </div>
              </div>
            </div></div>
          </div>

          {/* Comparador */}
          <div className="mscr" data-s="compare">
            <div className="mscr-view"><div className="mscr-in">
              <div className="cp">
                <div className="page-head" style={{ marginBottom: 48 }}>
                  <div className="page-ic"><Swords className="i" /></div>
                  <p className="page-t" style={{ fontSize: 36 }}><Trans i18nKey="landing.mac.cmp.title" components={{ acc: <span className="acc" /> }} /></p>
                  <p className="page-p">{t('landing.mac.cmp.lede')}</p>
                </div>
                <div className="cp-sel">
                  <div className="cp-g">
                    {(['a', 'b'] as const).map((side, i) => (
                      <span key={side} style={{ display: 'contents' }}>
                        {i === 1 && <div className="cp-vs">VS</div>}
                        <div>
                          <span className="cp-lb">{t(`landing.mac.cmp.${side}`)}</span>
                          <div className="cp-f"><span className="cp-sv">{t('landing.mac.cmp.pick')}</span><User className="i" /></div>
                        </div>
                      </span>
                    ))}
                  </div>
                  <div className="cp-b-w"><span className="cp-b"><Sparkle className="i idle" /><LoaderCircle className="i spin" /><span className="t-i">{t('landing.mac.cmp.start')}</span><span className="t-l">{t('landing.mac.cmp.busy')}</span></span></div>
                </div>
                <div className="cp-res">
                  {([['true', 'winner', CircleCheckBig], ['false', 'other', CircleAlert]] as const).map(([w, key, Icon]) => (
                    <div className="rc" data-w={w} key={key}>
                      <div className="rc-tag">{t('landing.mac.cmp.best')}</div>
                      <p className="rc-t">{t(`landing.mac.cmp.${key}.name`)}</p>
                      <ul>{(t(`landing.mac.cmp.${key}.points`, { returnObjects: true }) as string[]).map((p) => <li key={p}><span><Icon className="i" /></span><span>{p}</span></li>)}</ul>
                    </div>
                  ))}
                  <div className="vd">
                    <p className="vd-t"><Trophy className="i" /> {t('landing.mac.cmp.verdictTitle')}</p>
                    <p>{t('landing.mac.cmp.verdict')}</p>
                    <span>{t('landing.mac.cmp.suggested')}</span>
                  </div>
                </div>
              </div>
            </div></div>
          </div>
        </div>
      </div>
    </div>
  );
}
