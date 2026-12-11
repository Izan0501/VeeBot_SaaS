// Pie de página (prototipo: `<footer id="cierre">` de Main.dc.html). Una invitación a empezar, el robot de VeeBot hecho de
// partículas (forma `robot` del campo, en el hueco `.ft-logo`; la imagen queda de respaldo para lectores de pantalla y
// para cuando el campo no está), los enlaces y la marca en puntos con un foco de luz que sigue al mouse.
//
// Va DENTRO del <main> aislado, como última sección: ahí comparte el contexto de apilado con el canvas del campo
// (ver `footer.css`). El id es `cierre` y no `pie` porque `pie` choca con el `<symbol id="pie">` del dashboard.
// Los enlaces solo apuntan a lo que existe: no hay cuentas de redes ni política de cookies que mostrar.

import { ArrowRight, ChevronRight } from 'lucide-react';
import { useEffect, useRef, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { goToSection } from '../engine/anchor';
import { track } from '../engine/layout';
import { scroll } from '../engine/scrollStore';
import { registerLogo } from '../field/logo';
import SectionTag from './SectionTag';
import '../styles/tokens.css';
import '../styles/landing.css';
import '../styles/footer.css';

export default function SiteFooter() {
  const { t } = useTranslation();
  const foot = useRef<HTMLElement>(null);
  const logoEl = useRef<HTMLDivElement>(null);
  const word = useRef<HTMLDivElement>(null);
  const wordBox = useRef<ReturnType<typeof track> | null>(null);

  // El hueco del robot y la palabra se miden con el layout cacheado (nada se lee al mover el mouse).
  useEffect(() => {
    const off = logoEl.current ? registerLogo(logoEl.current) : undefined;
    wordBox.current = word.current ? track('ft:word', word.current) : null;
    return () => {
      off?.();
      wordBox.current?.untrack();
      wordBox.current = null;
    };
  }, []);

  // La animación de la palabra corre solo mientras el pie está a la vista.
  useEffect(() => {
    const el = foot.current;
    if (!el || !('IntersectionObserver' in window)) return;
    el.dataset.vis = 'false';
    const io = new IntersectionObserver(([e]) => (el.dataset.vis = String(!!e?.isIntersecting)));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const move = (e: PointerEvent<HTMLElement>) => {
    const w = word.current;
    const b = wordBox.current?.box;
    if (!w || !b) return;
    w.style.setProperty('--mx', `${(e.clientX - b.left).toFixed(0)}px`);
    w.style.setProperty('--my', `${(e.clientY + scroll.y - b.top).toFixed(0)}px`);
    w.dataset.on = 'true';
  };
  const leave = () => {
    if (word.current) word.current.dataset.on = 'false';
  };

  const title = t('landing.footer.cta.title', { returnObjects: true }) as string[];
  const link = (id: string, key: string) => (
    <li><a href={`#${id}`} onClick={(e) => goToSection(e, id)}>{t(`landing.footer.${key}`)}</a></li>
  );

  return (
    <div className="vb">
      <footer id="cierre" className="ft" ref={foot} onPointerMove={move} onPointerLeave={leave}>
        <div className="ft-bg" aria-hidden="true" />
        <div className="vwrap">
          <div className="ft-cta">
            <div>
              <SectionTag kind="search">{t('landing.footer.cta.eyebrow')}</SectionTag>
              <h2>{title[0]} <span>{title[1]}</span></h2>
              <p className="ft-p">{t('landing.footer.cta.text')}</p>
              <div className="ft-btns">
                <Link className="ft-b1" to="/onboarding">{t('landing.footer.cta.start')} <ArrowRight className="i" /></Link>
                <a className="ft-b2" href="#puntaje" onClick={(e) => goToSection(e, 'puntaje')}>{t('landing.footer.cta.how')} <ChevronRight className="i" /></a>
              </div>
            </div>
            <div className="ft-logo" ref={logoEl}>
              <img src="/Favicon.png" alt={t('landing.footer.cta.logoAlt')} width={413} height={426} loading="lazy" />
            </div>
          </div>

          <div className="ft-g">
            <div className="ft-id">
              <a className="ft-br" href="#hero" aria-label={t('landing.footer.home')} onClick={(e) => goToSection(e, 'hero')}>
                <img src="/Favicon.png" alt="" /><span>VeeBot</span>
              </a>
              <p>{t('landing.footer.about')}</p>
              <div className="ft-prov"><span>Gemini</span><span>Groq</span></div>
            </div>
            <div>
              <h3>{t('landing.footer.product.title')}</h3>
              <ul>
                {link('hero', 'product.links.home')}
                {link('DigitalTwin', 'product.links.twin')}
                {link('puntaje', 'product.links.score')}
                {link('comparator', 'product.links.comparator')}
                {link('pricing', 'product.links.pricing')}
              </ul>
            </div>
            <div>
              <h3>{t('landing.footer.resources.title')}</h3>
              <ul>
                {link('FAQ', 'resources.links.faq')}
                {link('mision', 'resources.links.mission')}
                <li><Link to="/contact">{t('landing.footer.resources.links.contact')}</Link></li>
              </ul>
            </div>
            <div>
              <h3>{t('landing.footer.legal.title')}</h3>
              <ul>
                <li><Link to="/privacy">{t('landing.footer.legal.links.privacy')}</Link></li>
                <li><Link to="/terms">{t('landing.footer.legal.links.terms')}</Link></li>
              </ul>
            </div>
          </div>

          <div className="ft-word" ref={word} aria-hidden="true">VeeBot</div>

          <div className="ft-b">
            <p className="ft-c">{t('landing.footer.rights', { year: new Date().getFullYear() })}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
