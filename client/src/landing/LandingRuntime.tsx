// Motor de la landing: driver de scroll, tier y, cuando el tier está listo, el chunk 3D diferido. Va dentro
// del <main> aislado de LandingLayout (el canvas fijo comparte su contexto de apilado con las secciones).

import { lazy, Suspense } from 'react';
import { useEngineBoot } from './engine/useEngineBoot';
import { ingestTimeline } from './ingest/timeline';

const Scene3D = lazy(() => import('./Scene3D'));

export default function LandingRuntime() {
  // `__veebot.freeze(t)` también congela la línea de tiempo de la ingesta.
  const { quality, no3d, onContextFail } = useEngineBoot(ingestTimeline.sync);
  if (!quality || no3d) return null;
  return (
    <Suspense fallback={null}>
      <Scene3D quality={quality} onContextFail={onContextFail} />
    </Suspense>
  );
}
