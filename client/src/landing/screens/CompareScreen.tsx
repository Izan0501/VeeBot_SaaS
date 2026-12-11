// Pantalla "Comparador Versus AI" del dashboard de muestra, compartida por la Mac (M3) y el teléfono del comparador
// (M5). Es una ilustración: los selectores son texto, no controles. En el teléfono (`chosen`), el candidato de cada
// selector aparece según `data-cmp` del dashboard (0: vacíos · 1: A elegido · 2: A y B · 3: analizando · 4: resultados).

import { CircleAlert, CircleCheckBig, LoaderCircle, Sparkle, Swords, Trophy, User } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';

export default function CompareScreen({ chosen = false }: { chosen?: boolean }) {
  const { t } = useTranslation();
  return (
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
                <div className="cp-f" data-side={side}>
                  <span className="cp-sv">
                    <span className="sv-pick">{t('landing.mac.cmp.pick')}</span>
                    {chosen && <span className="sv-name">{t(`landing.mac.cmp.${side === 'a' ? 'winner' : 'other'}.name`)}</span>}
                  </span>
                  <User className="i" />
                </div>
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
  );
}
