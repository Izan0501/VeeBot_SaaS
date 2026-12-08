// Sección 5, Digital Twin (prototipo: sección `#DigitalTwin` de Main.dc.html). La sección en sí es solo el marco: la
// escena (`TwinScene`: CV, entrevista y guion) llega en un chunk diferido tras `load`, en un momento ocioso, porque el
// JS inicial no tiene margen. Hasta entonces, un hueco con el alto exacto del tramo fijo (`twin-frame.css`) reserva
// el lugar, así que la página no cambia de largo. La cabeza de partículas la dibuja el campo (`field/shapes/head`).

import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { afterLoadIdle } from '../engine/idle';
import { useReveal } from '../engine/useReveal';
import '../styles/tokens.css';
import '../styles/landing.css';
import '../styles/twin-frame.css';

/** Si el chunk no llega (red cortada) la escena se omite: un `lazy` que falla sin captura desmontaría toda la landing. */
const TwinScene = lazy(() => import('./TwinScene').catch(() => ({ default: () => <></> })));

const Placeholder = () => (
  <div aria-hidden="true">
    <div className="gm-pin" />
    <div className="vwrap gm-fph" />
  </div>
);

export default function DigitalTwinSection() {
  const root = useRef<HTMLDivElement>(null);
  useReveal(root);
  const [ready, setReady] = useState(false);
  useEffect(() => afterLoadIdle(() => setReady(true)), []);
  return (
    <div className="vb" ref={root}>
      <section id="DigitalTwin" className="gm">
        {ready ? (
          <Suspense fallback={<Placeholder />}>
            <TwinScene />
          </Suspense>
        ) : (
          <Placeholder />
        )}
      </section>
    </div>
  );
}
