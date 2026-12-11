// Escena del Digital Twin (prototipo: sección `#DigitalTwin` de Main.dc.html): un tramo fijo en el que el scroll
// avanza una entrevista simulada. A la izquierda, el título y el CV de ejemplo; en el centro, el hueco donde el campo
// de partículas dibuja la cabeza del candidato (`field/shapes/head`); a la derecha, la entrevista. Debajo, lo que hay
// detrás del gemelo.
//
// Va en un chunk diferido con sus propios textos en español (el JS inicial no tiene margen); el inglés viene en
// `en.json`, que ya es diferido. React dibuja lo que depende del candidato elegido; todo lo que cambia con el scroll
// (mensajes, texto escrito, pasaje resaltado) lo escribe el guion (`twin/script`) directamente en el DOM.

import { Fingerprint, Inbox, Network, ShieldCheck, Sparkles, type LucideIcon } from 'lucide-react';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { useReveal } from '../engine/useReveal';
import TwinTag from './TwinTag';
import { resetTwin } from '../field/twin';
import es from '../i18n/twin.es.json';
import { startTwin, type TwinCand, type TwinDom, type TwinLabels, type TwinScript } from '../twin/script';
import '../styles/twin.css';

i18n.addResourceBundle('es', 'translation', { landing: { twin: es } }, true, false);

const FEATURE_ICONS: LucideIcon[] = [Fingerprint, Network, Inbox, ShieldCheck];
/** Carlos (1) va primero: es el candidato que aparece al llegar a la sección. */
const ORDER = [1, 0];

function collect(root: HTMLElement): TwinDom {
  const all = <T extends HTMLElement>(sel: string): T[] => [...root.querySelectorAll<T>(sel)];
  return {
    st: root.querySelector<HTMLElement>('.gm-st')!,
    pin: root.querySelector<HTMLElement>('.gm-pin')!,
    chat: root.querySelector<HTMLElement>('.gm-chat')!,
    msgs: root.querySelector<HTMLElement>('.gm-msgs')!,
    roll: root.querySelector<HTMLElement>('.gm-roll')!,
    head: root.querySelector<HTMLElement>('.gm-c')!,
    qs: all('.gm-roll > .gm-m.q'),
    as: all('.gm-roll > .gm-m.a'),
    texts: all('.gm-roll > .gm-m.a .gm-t'),
    srcs: all('.gm-roll > .gm-m.a .gm-src'),
    passes: all('.gm-pass'),
    asks: all<HTMLButtonElement>('.gm-askb'),
    extraBox: root.querySelector<HTMLElement>('.gm-extra')!,
    live: root.querySelector<HTMLElement>('.gm-live')!,
  };
}

export default function TwinScene() {
  const { t, i18n: lang } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const features = useRef<HTMLDivElement>(null);
  const script = useRef<TwinScript | null>(null);
  const [cand, setCand] = useState(1);
  useReveal(features);

  const cands = t('landing.twin.cands', { returnObjects: true }) as TwinCand[];
  const feats = t('landing.twin.features', { returnObjects: true }) as { title: string; text: string }[];
  const d = cands[cand]!;
  const labels = useMemo<TwinLabels>(
    () => ({
      sim: (first) => t('landing.twin.chat.sim', { first }),
      none: t('landing.twin.chat.none'),
      ghost: (label) => t('landing.twin.chat.ghost', { label }),
    }),
    // `t` cambia con el idioma.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang.language],
  );

  useEffect(() => {
    const s = startTwin(collect(root.current!));
    script.current = s;
    return () => {
      s.dispose();
      script.current = null;
      resetTwin();
    };
  }, []);
  // El color de la sala del Twin en modo claro sigue al candidato (`palette.css`: celeste con Carlos, durazno con María).
  useEffect(() => {
    document.documentElement.dataset.twinCand = String(cand);
    return () => {
      delete document.documentElement.dataset.twinCand;
    };
  }, [cand]);
  // Candidato nuevo o idioma nuevo: el guion vuelve a empezar con los datos que corresponden.
  useEffect(() => script.current?.setCand(cand, cands, labels), [cand, cands, labels]);

  return (
    <div ref={root}>
      <div className="gm-pin">
        <div className="gm-st" data-cand={cand}>
          <div className="gm-l">
            <div className="gm-h">
              <TwinTag cand={cand} label={t('landing.twin.eyebrow')} names={[cands[0]!.first, cands[1]!.first]} />
              <h2><Trans i18nKey="landing.twin.title" components={{ acc: <span /> }} /></h2>
              <p className="lede"><Trans i18nKey="landing.twin.lede" components={{ strong: <strong /> }} /></p>
            </div>
            <div className="gm-cv" role="group" aria-label={t('landing.twin.cv.label')}>
              <div className="gm-cv-top"><span className="gm-cv-ic">PDF</span><b>{d.file}</b><small>{t('landing.twin.cv.pages')}</small></div>
              {d.pass.map(([title, period, text], i) => (
                <p className="gm-pass" key={i}>
                  <i className="gm-n">{i + 1}</i>
                  <b>{title}</b>
                  {period && <small>{period}</small>}
                  <span>{text}</span>
                </p>
              ))}
            </div>
          </div>

          <div className="gm-c">
            <p className="gm-note">{t('landing.twin.note')}</p>
            <div className="gm-cands" role="group" aria-label={t('landing.twin.pick')}>
              {ORDER.map((c) => (
                <button className="gm-cand" type="button" aria-pressed={cand === c} onClick={() => setCand(c)} key={c}>{cands[c]!.name}</button>
              ))}
            </div>
          </div>

          <div className="gm-r">
            <div className="gm-chat" role="group" aria-label={t('landing.twin.chat.label')}>
              <div className="gm-chat-h">
                <span className="gm-av" aria-hidden="true">{d.first.charAt(0)}</span>
                <div><b>{d.name}</b><small>{t('landing.twin.chat.sub')}</small></div>
                <span className="gm-chip">{t('landing.twin.chat.chip')}</span>
              </div>
              <div className="gm-msgs" aria-hidden="true">
                <div className="gm-roll" data-roll="init">
                  {d.qa.map((qa, i) => (
                    <Fragment key={i}>
                      <div className="gm-m q"><small>{t('landing.twin.chat.you')}</small><p>{qa.q}</p></div>
                      <div className="gm-m a"><small>{t('landing.twin.chat.sim', { first: d.first })}</small><p className="gm-t" /><span className="gm-src" /></div>
                    </Fragment>
                  ))}
                  <div className="gm-extra" />
                </div>
              </div>
              <div className="gm-ask">
                <span>{t('landing.twin.chat.ask')}</span>
                {d.extra.map((qa, i) => (
                  <button className="gm-askb" type="button" onClick={() => script.current?.ask(i)} key={i}>{qa.q}</button>
                ))}
              </div>
              <div className="sr-only">{d.sr}</div>
              <div className="sr-only gm-live" aria-live="polite" />
            </div>
          </div>
        </div>
      </div>

      <div className="vwrap gm-f rv" ref={features}>
        {feats.map((f, i) => {
          const Icon = FEATURE_ICONS[i] ?? Sparkles;
          return (
            <div key={i}><Icon className="i" /><h3>{f.title}</h3><p>{f.text}</p></div>
          );
        })}
      </div>
    </div>
  );
}
