// Bloque que el navegador deja de renderizar mientras está lejos de la pantalla (`content-visibility`): sin estilo,
// layout ni pintura, así que sus animaciones infinitas no le cuestan nada al resto de la página. Lo usan las
// secciones todavía sin migrar y el footer, que se animan sin parar aunque no se vean.

import { useEffect, useRef, type ReactNode } from 'react';
import '../styles/deferred.css';

export default function Deferred({ children }: { children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);

  // Se activa recién después de un primer render completo: el navegador guarda el alto real de cada bloque, así
  // la página no cambia de largo y los enlaces del navbar siguen cayendo donde corresponde.
  useEffect(() => {
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => el.current?.setAttribute('data-on', ''));
    });
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div ref={el} className="vb-deferred">
      {children}
    </div>
  );
}
