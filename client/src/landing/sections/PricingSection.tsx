// Sección 6, Precios (prototipo: sección `#pricing` de Main.dc.html): Starter y Agency. Los límites y las funciones de
// cada plan son los de la base (`plan_entitlements` y `plans`, ver Planes_y_Limites): 3 consultas al asistente y
// 3 mensajes con el Digital Twin de por vida en Starter, comparador y correos solo en Agency, retención de 25 días en
// Starter. Lo que el producto todavía no decide (tope mensual de CVs, exportación, canal de soporte) no se promete.

import { Check, Crown, Rocket, X } from 'lucide-react';
import { useRef, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useReveal } from '../engine/useReveal';
import SectionTag from './SectionTag';
import '../styles/tokens.css';
import '../styles/landing.css';
import '../styles/pricing.css';

export default function PricingSection() {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);
  const list = (key: string) => t(key, { returnObjects: true }) as string[];
  return (
    <div className="vb" ref={root}>
      <section id="pricing" className="pr">
        <div className="vwrap">
          <div className="pr-h rv">
            <SectionTag kind="pricing">{t('landing.pricing.eyebrow')}</SectionTag>
            <h2>{t('landing.pricing.title')}</h2>
            <p>{t('landing.pricing.lede')}</p>
          </div>
          <div className="pr-g">
            <div className="pc rv">
              <h3>{t('landing.pricing.starter.name')}</h3>
              <p>{t('landing.pricing.starter.tagline')}</p>
              <div className="pc-v">{t('landing.pricing.starter.price')} <small>{t('landing.pricing.starter.per')}</small></div>
              <ul>
                {list('landing.pricing.starter.on').map((f) => <li key={f}><b><Check className="i" /></b>{f}</li>)}
                {list('landing.pricing.starter.off').map((f) => <li className="off" key={f}><b><X className="i" /></b>{f}</li>)}
              </ul>
              <Link className="pc-b" to="/onboarding">{t('landing.pricing.starter.cta')}</Link>
            </div>
            <div className="pa rv" style={{ '--dl': '120ms' } as CSSProperties}>
              <div className="pa-tag">{t('landing.pricing.agency.tag')}</div>
              <h3>{t('landing.pricing.agency.name')} <Crown className="i" /></h3>
              <p>{t('landing.pricing.agency.tagline')}</p>
              <div className="pa-v">{t('landing.pricing.agency.price')} <small>{t('landing.pricing.agency.per')}</small></div>
              <div className="pa-hr" />
              <ul>
                {list('landing.pricing.agency.on').map((f) => <li key={f}><b><Check className="i" /></b>{f}</li>)}
              </ul>
              <Link className="pa-b" to="/upgrade"><Rocket className="i" />{t('landing.pricing.agency.cta')}</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
