// Motor de la landing: driver de scroll, tier y, cuando el tier está listo, los chunks diferidos: la escena 3D
// y el campo de partículas de fondo (ADR-18). Va dentro del <main> aislado de LandingLayout (los canvas fijos
// comparten su contexto de apilado con las secciones).

import { lazy, Suspense } from 'react';
import { useEngineBoot } from './engine/useEngineBoot';
import { fallbackTier } from './engine/quality';
import { ingestTimeline } from './ingest/timeline';

const Scene3D = lazy(() => import('./Scene3D'));
const FieldLayer = lazy(() => import('./field/FieldLayer'));

export default function LandingRuntime() {
  // `__veebot.freeze(t)` también congela la línea de tiempo de la ingesta.
  const { quality, no3d, onContextFail } = useEngineBoot(ingestTimeline.sync);
  // El campo es 2D: sin WebGL también se muestra (con el tier que dé la heurística).
  const fieldTier = quality?.tier ?? (no3d ? fallbackTier() : null);
  return (
    <>
      {fieldTier && (
        <Suspense fallback={null}>
          <FieldLayer tier={fieldTier} />
        </Suspense>
      )}
      {quality && !no3d && (
        <Suspense fallback={null}>
          <Scene3D quality={quality} onContextFail={onContextFail} />
        </Suspense>
      )}
    </>
  );
}
