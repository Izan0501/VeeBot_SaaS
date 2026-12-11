// Sección 7, Preguntas frecuentes (prototipo: sección `#FAQ` de Main.dc.html): acordeón con una sola respuesta
// abierta a la vez. Cada botón lleva `aria-expanded` y `aria-controls`; la respuesta cerrada queda fuera del árbol de
// accesibilidad (`inert`). Las respuestas son lo que hace el código (proveedores de IA, rúbrica, límite de 10 MB del
// PDF, descarte automático apagado por defecto).

import { Bot, Brain, ChevronDown, CircleCheck, MessageSquare, ScanLine, Shield, Target, type LucideIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { useReveal } from '../engine/useReveal';
import SectionTag from './SectionTag';
import '../styles/tokens.css';
import '../styles/landing.css';
import '../styles/faq.css';

/** Un ícono por pregunta, en el orden de `landing.faq.items`. */
const ICONS: LucideIcon[] = [Brain, Target, ScanLine, CircleCheck, Bot, Shield, MessageSquare];

export default function FaqSection() {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);
  const [open, setOpen] = useState<number | null>(null);
  const items = t('landing.faq.items', { returnObjects: true }) as { q: string; a: string }[];
  return (
    <div className="vb" ref={root}>
      <section id="FAQ" className="fq">
        <div className="fq-w">
          <div className="fq-h rv">
            <SectionTag kind="faq">{t('landing.faq.eyebrow')}</SectionTag>
            <h2><Trans i18nKey="landing.faq.title" components={{ acc: <span /> }} /></h2>
            <p>{t('landing.faq.lede')}</p>
          </div>
          <div className="fq-l">
            {items.map((f, i) => {
              const Icon = ICONS[i] ?? Brain;
              const on = open === i;
              return (
                <div className="fq-i" data-open={on} key={i}>
                  <button className="fq-q" type="button" aria-expanded={on} aria-controls={`faq-a-${i}`} id={`faq-q-${i}`} onClick={() => setOpen(on ? null : i)}>
                    <span className="fq-ql"><span className="fq-ic"><Icon className="i" /></span><span className="fq-qt">{f.q}</span></span>
                    <ChevronDown className="i fq-ch" />
                  </button>
                  <div className="fq-a" id={`faq-a-${i}`} role="region" aria-labelledby={`faq-q-${i}`} inert={!on}>
                    <div><p>{f.a}</p></div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
