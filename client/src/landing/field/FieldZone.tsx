// Marca una sección como zona del campo de partículas: mientras la recorre, el campo toma la forma `state`.
// El `div` no tiene estilo: no cambia el layout (las secciones siguen siendo bloques en el mismo orden).

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { registerZone, type FieldState } from './zones';

/** `ramp`: dónde empieza (fracción del viewport) y cuánto dura el paso a esta forma, si no es el de siempre. */
export default function FieldZone({ state, ramp, children }: { state: FieldState; ramp?: readonly [number, number]; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  const id = useId();
  const rampStart = ramp?.[0];
  const rampSpan = ramp?.[1];
  useEffect(() => {
    if (!el.current) return;
    return registerZone(id, el.current, state, rampStart === undefined ? undefined : { start: rampStart, span: rampSpan ?? 0.7 });
  }, [id, state, rampStart, rampSpan]);
  return (
    <div ref={el} data-field-zone={state}>
      {children}
    </div>
  );
}
