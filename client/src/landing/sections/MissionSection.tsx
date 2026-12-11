// Misión (prototipo: sección `#mision` de Main.dc.html): por qué existe VeeBot y cuatro principios. El texto va a la
// izquierda y, a la derecha, el fondo de partículas dibuja la "V" de VeeBot (forma `mark` del campo).

import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useReveal } from '../engine/useReveal';
import SectionTag from './SectionTag';
import '../styles/tokens.css';
import '../styles/landing.css';
import '../styles/mission.css';

export default function MissionSection() {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);
  const pillars = t('landing.mission.pillars', { returnObjects: true }) as { title: string; text: string }[];
  return (
    <div className="vb" ref={root}>
      <section id="mision" className="mis">
        <div className="vwrap">
          <div className="mis-h rv">
            <SectionTag kind="mission">{t('landing.mission.eyebrow')}</SectionTag>
            <h2>{t('landing.mission.title')}</h2>
            <p className="lede">{t('landing.mission.lede')}</p>
          </div>
          <div className="mis-g rv">
            {pillars.map((p, i) => (
              <div key={i}><h3>{p.title}</h3><p>{p.text}</p></div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
