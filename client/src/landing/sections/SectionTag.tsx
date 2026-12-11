// Cartel de sección (el que va sobre cada título). Antes era una misma píldora con un ícono de librería que solo cambiaba
// de color; ahora cada uno es un objeto propio de su sección (una celda de Excel, dos cápsulas enfrentadas, un ticket, una
// burbuja de chat, un campo de búsqueda…) con un glifo de puntos que se ordena al entrar en pantalla, como el campo de
// partículas del fondo. El texto es el de siempre: no se afirma nada nuevo.
//
// - Sin estado de React: un IntersectionObserver escribe `data-in` (ya apareció) y `data-vis` (está a la vista, para los
//   movimientos de reposo) directamente en el elemento. Con `?poster=1` o movimiento reducido no se oculta nada.
// - La etiqueta va letra por letra solo a la vista: el lector de pantalla lee el texto entero (`.stag-sr`).

import { useLayoutEffect, useMemo, useRef, type CSSProperties, type RefObject } from 'react';
import { scroll } from '../engine/scrollStore';
import { GLYPHS, scatter, type GlyphSpec } from './tagGlyphs';
import '../styles/tokens.css';
import '../styles/tag.css';

export type TagKind = 'data' | 'versus' | 'mission' | 'pricing' | 'faq' | 'search';

function Glyph({ id }: { id: string }) {
  const g: GlyphSpec = GLYPHS[id]!;
  const start = useMemo(() => scatter(id, g.dots.length), [id, g.dots.length]);
  return (
    <svg className="stag-g" viewBox={`0 0 ${g.w} ${g.h}`} width={g.w} height={g.h} aria-hidden="true">
      {g.dots.map((d, i) => (
        <circle
          key={i}
          cx={d.x}
          cy={d.y}
          r={d.r}
          className={d.g ? `${d.c} ${d.g}` : d.c}
          style={{ '--sx': `${start[i]!.sx.toFixed(1)}px`, '--sy': `${start[i]!.sy.toFixed(1)}px`, '--dl': `${i * 16}ms`, '--mx': d.mx !== undefined ? `${d.mx.toFixed(1)}px` : undefined, '--my': d.my !== undefined ? `${d.my.toFixed(1)}px` : undefined } as CSSProperties}
        />
      ))}
    </svg>
  );
}

export function Label({ text }: { text: string }) {
  const chars = Array.from(text);
  return (
    <span className="stag-lbl" aria-hidden="true">
      {chars.map((c, i) => (
        <span className="stag-ch" style={{ '--i': i } as CSSProperties} key={i}>{c}</span>
      ))}
    </span>
  );
}

/**
 * Aparición y vista de un cartel: `data-in` (ya entró, una vez) y `data-vis` (está a la vista) se escriben directo en el
 * elemento, sin estado de React. Con `?poster=1` o movimiento reducido no se oculta nada. `onChange` avisa al cartel que
 * necesita despertar al driver (el del Twin).
 */
export function useTagReveal(ref: RefObject<HTMLElement | null>, onChange?: (visible: boolean) => void): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || scroll.poster || scroll.reducedMotion || !('IntersectionObserver' in window)) return;
    // Oculto antes del primer cuadro (layout effect): sin parpadeo del estado final.
    el.dataset.in = 'false';
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          el.dataset.vis = String(e.isIntersecting);
          if (e.isIntersecting && el.dataset.in !== 'true') el.dataset.in = 'true';
          onChange?.(e.isIntersecting);
        }
      },
      { rootMargin: '0px 0px -6% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
    // `onChange` no cambia el observador: se lee la versión vigente al disparar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref]);
}

export default function SectionTag({ kind, children }: { kind: TagKind; children: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useTagReveal(ref);

  const label = <Label text={children} />;
  return (
    <span ref={ref} className="stag" data-kind={kind} style={{ '--n': Array.from(children).length } as CSSProperties}>
      <span className="stag-sr">{children}</span>
      {kind === 'versus' ? (
        <>
          <span className="stag-cap a"><Glyph id="versusA" /></span>
          <span className="stag-mid">{label}</span>
          <span className="stag-cap b"><Glyph id="versusB" /></span>
        </>
      ) : kind === 'pricing' ? (
        <>
          <span className="stag-stub"><Glyph id="pricing" /></span>
          <span className="stag-perf" aria-hidden="true" />
          {label}
        </>
      ) : (
        <>
          <span className="stag-med"><Glyph id={kind} /></span>
          {label}
          {kind === 'mission' && <span className="stag-rule" aria-hidden="true" />}
          {kind === 'data' && <span className="stag-handle" aria-hidden="true" />}
          {kind === 'search' && <span className="stag-caret" aria-hidden="true" />}
        </>
      )}
    </span>
  );
}
