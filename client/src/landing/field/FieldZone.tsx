// Marca una sección como zona del campo de partículas: mientras la recorre, el campo toma la forma `state`.
// El `div` no tiene estilo: no cambia el layout (las secciones siguen siendo bloques en el mismo orden).

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { registerZone, type FieldState } from './zones';

export default function FieldZone({ state, children }: { state: FieldState; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  const id = useId();
  useEffect(() => {
    if (!el.current) return;
    return registerZone(id, el.current, state);
  }, [id, state]);
  return (
    <div ref={el} data-field-zone={state}>
      {children}
    </div>
  );
}
