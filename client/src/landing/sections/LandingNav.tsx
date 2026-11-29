// Navbar de la landing (prototipo: .nb de Main.dc.html, misma estructura que el Navbar.jsx anterior).
// - Estado compacto al pasar 40 px de scroll: un atributo que escribe la fase `write` del driver, sin estado de
//   React por cuadro.
// - Sección activa por IntersectionObserver (una línea al 45 % de la pantalla), no midiendo en cada cuadro.
// - El indicador se mueve con clip-path; las posiciones de los links se miden al montar, al cambiar el tamaño
//   de la píldora o el idioma, y cuando cargan las fuentes.

import { ChevronRight, Globe, Menu, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { addTask, scrollToY } from '../engine/FrameDriver';
import { scroll } from '../engine/scrollStore';
import '../styles/tokens.css';
import '../styles/landing.css';

/** Secciones de la landing (los ids que ya usan las secciones actuales) y su clave de texto. */
const LINKS = [
  ['hero', 'home'],
  ['data', 'data'],
  ['analytics', 'metrics'],
  ['comparator', 'comparator'],
  ['DigitalTwin', 'twin'],
  ['pricing', 'pricing'],
  ['FAQ', 'faq'],
] as const;
type SectionId = (typeof LINKS)[number][0];

/** Alto del navbar: el desplazamiento a una sección deja ese margen arriba. */
const NAV_OFFSET = 80;

export default function LandingNav() {
  const { t, i18n } = useTranslation();
  const nav = useRef<HTMLElement>(null);
  const pill = useRef<HTMLDivElement>(null);
  const glide = useRef<HTMLDivElement>(null);
  const spans = useRef(new Map<SectionId, { l: number; r: number }>());
  const [menu, setMenu] = useState(false);
  const [active, setActive] = useState<SectionId>('hero');
  const [hover, setHover] = useState<SectionId | null>(null);
  const [measured, setMeasured] = useState(0);

  // Estado compacto: se escribe solo cuando cambia.
  useEffect(() => {
    let last: boolean | null = null;
    return addTask('write', () => {
      const on = scroll.y > 40;
      if (on !== last && nav.current) {
        last = on;
        nav.current.dataset.scrolled = String(on);
      }
    });
  }, []);

  // Sección activa: la que cruza la línea del 45 % de la pantalla.
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id as SectionId);
      },
      { rootMargin: '-45% 0px -55% 0px' },
    );
    for (const [id] of LINKS) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, []);

  // Posiciones de los links dentro de la píldora: después del primer cuadro (fuera del loop y del render inicial).
  useEffect(() => {
    const p = pill.current;
    if (!p) return;
    const read = () => {
      const w = p.clientWidth;
      p.querySelectorAll<HTMLAnchorElement>('.nb-l').forEach((a) => {
        spans.current.set(a.dataset.id as SectionId, { l: a.offsetLeft, r: w - a.offsetLeft - a.offsetWidth });
      });
      setMeasured((n) => n + 1);
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(p);
    let alive = true;
    void document.fonts?.ready.then(() => alive && read());
    return () => {
      alive = false;
      ro.disconnect();
    };
  }, [i18n.language]);

  // Indicador: sobre el link con el puntero o, si no hay, sobre el de la sección activa.
  useLayoutEffect(() => {
    const g = glide.current;
    const span = spans.current.get(hover ?? active);
    if (!g || !span) return;
    g.style.setProperty('--l', `${span.l}px`);
    g.style.setProperty('--r', `${span.r}px`);
    g.dataset.on = 'true';
    // La primera ubicación no se anima.
    if (!g.dataset.ready) requestAnimationFrame(() => (g.dataset.ready = 'true'));
  }, [hover, active, measured]);

  // Escape cierra el menú móvil.
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);

  const go = (e: MouseEvent<HTMLAnchorElement>, id: SectionId) => {
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    setMenu(false);
    scrollToY(Math.max(0, el.getBoundingClientRect().top + window.scrollY - NAV_OFFSET));
  };

  const toggleLang = () => {
    const next = i18n.language?.startsWith('es') ? 'en' : 'es';
    void i18n.changeLanguage(next);
    try {
      localStorage.setItem('app_language', next);
    } catch {
      // Sin almacenamiento (modo privado): el idioma vale para esta visita.
    }
  };
  const lang = (i18n.language ?? 'es').slice(0, 2);

  return (
    <div className="vb">
      <nav ref={nav} className="nb" aria-label={t('landing.nav.label')} data-scrolled="false" data-menu={String(menu)}>
        <div className="nb-shell" />
        <div className="nb-in">
          <div className="nb-side">
            <div className="nb-fade">
              <a className="nb-logo" href="#hero" aria-label={t('landing.nav.home')} onClick={(e) => go(e, 'hero')}>
                <img src="/Favicon.png" alt="VeeBot" width={44} height={44} />
              </a>
            </div>
          </div>
          <div className="nb-mid">
            <div className="nb-pill" ref={pill} onMouseLeave={() => setHover(null)}>
              <div className="nb-glide" ref={glide} />
              {LINKS.map(([id, key]) => (
                <a
                  key={id}
                  className="nb-l"
                  href={`#${id}`}
                  data-id={id}
                  aria-current={active === id ? 'location' : undefined}
                  onMouseEnter={() => setHover(id)}
                  onClick={(e) => go(e, id)}
                >
                  {t(`landing.nav.links.${key}`)}
                </a>
              ))}
            </div>
            <div className="nb-div" />
          </div>
          <div className="nb-side r">
            <div className="nb-fade">
              <button className="nb-lang" type="button" title={t('landing.nav.language')} aria-label={t('landing.nav.language')} onClick={toggleLang}>
                <Globe className="i" />
                <span>{lang}</span>
              </button>
              <Link className="nb-login" to="/login">{t('landing.nav.login')}</Link>
              <Link className="nb-cta" to="/onboarding">{t('landing.nav.cta')} <ChevronRight className="i" /></Link>
            </div>
          </div>
          <button className="nb-tg" type="button" aria-label={t(menu ? 'landing.nav.closeMenu' : 'landing.nav.openMenu')} aria-expanded={menu} aria-controls="nb-menu" onClick={() => setMenu((v) => !v)}>
            {menu ? <X className="i" /> : <Menu className="i" />}
          </button>
        </div>
      </nav>
      <div className="nb-menu" id="nb-menu">
        {LINKS.map(([id, key]) => (
          <a key={id} href={`#${id}`} onClick={(e) => go(e, id)}>{t(`landing.nav.links.${key}`)}</a>
        ))}
        <div className="nb-m-sep" />
        <Link className="nb-m-login" to="/login" onClick={() => setMenu(false)}>{t('landing.nav.login')}</Link>
        <Link className="nb-m-cta" to="/onboarding" onClick={() => setMenu(false)}>{t('landing.nav.ctaFree')}</Link>
      </div>
    </div>
  );
}
