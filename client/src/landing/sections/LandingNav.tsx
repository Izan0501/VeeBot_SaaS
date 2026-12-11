// Navbar de la landing (prototipo: .nb de Main.dc.html, misma estructura que el Navbar.jsx anterior).
// - Tres modos según el scroll (`engine/navIsland`): arriba (navbar completo), visible (compacto, tras 40 px) y escondido
//   (una bajada continua de 120 px más lo repliega; la mínima subida lo vuelve a abrir). Los atributos y las variables
//   CSS las escribe la fase `write` del driver solo cuando cambian: no hay estado de React por cuadro.
// - Esconder y mostrar es una Dynamic Island: la píldora se repliega a una cápsula y desaparece en el borde de arriba;
//   al volver, la cápsula asoma y se ensancha con rebote hasta ser el navbar. Los resortes y su porqué, en `navIsland`.
// - Sección activa por IntersectionObserver (una línea al 45 % de la pantalla), no midiendo en cada cuadro.
// - El indicador se mueve con clip-path; las posiciones de los links se miden al montar, al cambiar el tamaño
//   de la píldora o el idioma, y cuando cargan las fuentes.

import { ChevronRight, Globe, Menu, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { addTask, scrollToY, wake } from '../engine/FrameDriver';
import { NAV_OFFSET } from '../engine/anchor';
import { setDebugSection } from '../engine/debug';
import { track } from '../engine/layout';
import { clamp } from '../engine/math';
import { createIntent, createIsland, SHOW_RUN, type NavMode } from '../engine/navIsland';
import { scroll } from '../engine/scrollStore';
import '../styles/tokens.css';
import '../styles/landing.css';

/** Secciones de la landing, en el orden de la página (el de `LandingPage`), y su clave de texto. La misión no está en el menú. */
const LINKS = [
  ['hero', 'home'],
  ['DigitalTwin', 'twin'],
  ['analytics', 'metrics'],
  ['comparator', 'comparator'],
  ['data', 'data'],
  ['pricing', 'pricing'],
  ['FAQ', 'faq'],
] as const;
type SectionId = (typeof LINKS)[number][0];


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
  /** Tramo de aparición de cada link: avance del ancho de la isla en que ya lo cubre (`t`) y velocidad con que se muestra (`r`). */
  const reveals = useRef(new Map<SectionId, { t: number; r: number }>());
  // Lo que impide esconder el navbar. Son refs porque la tarea del driver los lee en cada cuadro sin re-render.
  const menuOpen = useRef(false);
  const kbdFocus = useRef(false);
  const wantReveal = useRef(false);
  /** Desplazamiento pedido desde el navbar: mientras dura, el navbar queda visible aunque el scroll baje. */
  const rideLock = useRef(false);
  menuOpen.current = menu;

  // Modo del navbar y recorrido de la isla.
  useEffect(() => {
    const el = nav.current;
    if (!el) return;
    // El alto del documento sale del layout cacheado: acota `y` (rebote de iOS) sin leer layout en el loop.
    const doc = track('nav:doc', document.documentElement);
    const intent = createIntent(scroll.y, matchMedia('(pointer: coarse)').matches ? SHOW_RUN.coarse : SHOW_RUN.fine);
    const isl = createIsland(intent.mode, scroll.reducedMotion);
    const unlock = (): void => {
      rideLock.current = false;
    };
    window.addEventListener('wheel', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
    let lastMove = 0;
    let mode: NavMode | null = null;
    let fx = '';
    let hide = '';
    let snap = 0;
    /** Hay valores sin escribir (arranque, o una transición que dejó los resortes ya en reposo, como volver al tope). */
    let dirty = true;
    // Cada variable va en el elemento que la usa, no en `.nb`: así un cuadro de la isla recalcula el estilo de la cápsula
    // (--gx, --gy, --gs, --gp), de los links (--gp en `.nb-mid`) y del botón de menú, y no el de todo el navbar.
    const shell = el.querySelector<HTMLElement>('.nb-shell');
    const mid = el.querySelector<HTMLElement>('.nb-mid');
    const tg = el.querySelector<HTMLElement>('.nb-tg');
    const put = (to: HTMLElement | null, name: string, v: number): void => to?.style.setProperty(name, v.toFixed(4));
    const off = addTask('write', (f) => {
      const max = Math.max(0, doc.box.height - scroll.vh);
      // El modo anterior se lee antes de que el foco lo cambie: si no, la isla no vería la transición y no se abriría.
      const prev = intent.mode;
      if (wantReveal.current) {
        wantReveal.current = false;
        intent.reveal(f.time);
      }
      if (rideLock.current) {
        if (lastMove === 0 || Math.abs(intent.dy) > 0.5) lastMove = f.time;
        else if (f.time - lastMove > 0.35) rideLock.current = false;
      } else lastMove = 0;
      const next = intent.step(clamp(scroll.y, 0, max), f.time, menuOpen.current || kbdFocus.current || rideLock.current);
      if (mode === null) {
        mode = next;
        el.dataset.scrolled = String(next !== 'top');
      } else if (next !== prev) {
        mode = next;
        el.dataset.scrolled = String(next !== 'top');
        isl.go(next, prev, f.time);
        dirty = true;
        if (isl.snapped) {
          el.dataset.snap = 'true';
          snap = 2;
        }
      }
      const busy = isl.step(f.dt, f.time);
      if (busy || dirty || fx !== 'false') {
        dirty = false;
        const v = isl.values;
        put(shell, '--gx', v.gx);
        put(shell, '--gy', v.gy);
        put(shell, '--gs', v.gs);
        put(shell, '--gp', v.gp);
        put(mid, '--gp', v.gp);
        put(tg, '--gp', v.gp);
      }
      const nextFx = String(busy);
      if (nextFx !== fx) el.dataset.fx = fx = nextFx;
      const nextHide = String(isl.hidden);
      if (nextHide !== hide) el.dataset.hide = hide = nextHide;
      // El `snap` apaga las transiciones del cuerpo solo durante el cuadro del cambio.
      if (snap > 0 && --snap === 0) delete el.dataset.snap;
      return busy || intent.pending || snap > 0;
    });
    setDebugSection('nav', () => ({ mode, ...isl.values, busy: isl.busy, hidden: isl.hidden }));
    return () => {
      off();
      doc.untrack();
      setDebugSection('nav', null);
      window.removeEventListener('wheel', unlock);
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('keydown', unlock);
    };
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
      const nb = nav.current;
      if (nb) {
        if (p.offsetWidth > 0) {
          // La cápsula del compacto toma exactamente la medida y el lugar de la píldora de links (así el navbar no cambia al
          // compactar). El centro de la píldora no es el de la pantalla: el separador de la derecha ocupa lugar.
          const nr = nb.getBoundingClientRect();
          const pr = p.getBoundingClientRect();
          // `.nb-in` puede estar en medio de una transición de `transform` (la bajada de 14 px de móvil al volver a
          // escritorio): se le resta el desplazamiento vigente para medir el lugar real de la píldora.
          const inEl = p.closest<HTMLElement>('.nb-in');
          const dy = inEl ? new DOMMatrixReadOnly(getComputedStyle(inEl).transform).m42 : 0;
          nb.style.setProperty('--W', `${pr.width.toFixed(2)}px`);
          nb.style.setProperty('--H', `${pr.height.toFixed(2)}px`);
          nb.style.setProperty('--X', `${(pr.left + pr.width / 2 - (nr.left + nr.width / 2)).toFixed(2)}px`);
          nb.style.setProperty('--CY', `${(pr.top + pr.height / 2 - nr.top - dy).toFixed(2)}px`);
        } else {
          // En móvil la píldora no existe: valen las medidas de la hoja de estilos.
          for (const v of ['--W', '--H', '--X', '--CY']) nb.style.removeProperty(v);
        }
      }
      // Medidas de la isla (variables CSS del navbar) para saber en qué punto del ensanche cubre a cada link.
      const cs = nb ? getComputedStyle(nb) : null;
      const full = parseFloat(cs?.getPropertyValue('--W') ?? '') || 617;
      const seed = parseFloat(cs?.getPropertyValue('--SW') ?? '') || 46;
      p.querySelectorAll<HTMLAnchorElement>('.nb-l').forEach((a) => {
        const id = a.dataset.id as SectionId;
        spans.current.set(id, { l: a.offsetLeft, r: w - a.offsetLeft - a.offsetWidth });
        // La isla es simétrica: cubre al link cuando su semiancho llega al borde lejano del link.
        const reach = Math.abs(a.offsetLeft + a.offsetWidth / 2 - w / 2) + a.offsetWidth / 2;
        // El tramo termina antes del final del recorrido (0.96): los links de las puntas empiezan tarde y con una
        // pendiente fija nunca llegaban a opacidad 1 hasta que se apagaba el efecto, dos segundos de links opacos y borrosos.
        const t = clamp((2 * reach - seed) / (full - seed), 0.05, 0.9);
        const r = 1 / Math.min(0.22, 0.96 - t);
        reveals.current.set(id, { t, r });
        a.style.setProperty('--t', t.toFixed(3));
        a.style.setProperty('--tk', r.toFixed(2));
      });
      setMeasured((n) => n + 1);
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(p);
    if (nav.current) ro.observe(nav.current);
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
    // Mientras la isla se abre, el indicador aparece junto con el link que marca, no antes.
    const rv = reveals.current.get(hover ?? active);
    g.style.setProperty('--t', String(rv?.t ?? 0.5));
    g.style.setProperty('--tk', String(rv?.r ?? 4.5));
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
    rideLock.current = true;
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
      <nav
        ref={nav}
        className="nb"
        aria-label={t('landing.nav.label')}
        data-scrolled="false"
        data-menu={String(menu)}
        data-fx="false"
        data-hide="false"
        data-rm={scroll.reducedMotion ? 'true' : undefined}
        onFocus={(e) => {
          // Con el teclado, entrar al navbar lo muestra aunque esté escondido: los links siguen en el árbol de accesibilidad.
          if (e.target.matches(':focus-visible')) {
            kbdFocus.current = true;
            wantReveal.current = true;
            wake(4);
          }
        }}
        onBlur={() => {
          kbdFocus.current = false;
        }}
      >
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
