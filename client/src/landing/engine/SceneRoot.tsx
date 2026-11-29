// Monta el motor 3D (Engine3D) en un contenedor fijo. El ciclo de vida es imperativo: React solo decide
// cuándo existe. En StrictMode y en la recarga en caliente el efecto corre dos veces: el motor anterior se
// libera por completo (GPU, listeners, observers y contexto) antes de crear el siguiente.

import { useEffect, useLayoutEffect, useRef } from 'react';
import { Engine3D } from './Engine3D';
import type { QualityConfig } from './quality';
import type { ControllerFactory } from './Stage';

export interface SceneRootProps {
  quality: QualityConfig;
  controllers: Record<string, ControllerFactory>;
  /** WebGL perdido sin recuperación: la landing pasa a `data-no3d`. */
  onContextFail: () => void;
}

export default function SceneRoot({ quality, controllers, onContextFail }: SceneRootProps) {
  const host = useRef<HTMLDivElement>(null);
  // Controladores y callback se leen por referencia: si el padre los recrea en cada render, el motor no se
  // reconstruye. Solo un cambio de calidad (otro tier) rehace la escena.
  const latest = useRef({ controllers, onContextFail });
  useLayoutEffect(() => {
    latest.current = { controllers, onContextFail };
  });

  useEffect(() => {
    if (!host.current) return;
    const engine = new Engine3D(host.current, {
      quality,
      getController: (id) => latest.current.controllers[id],
      onContextFail: () => latest.current.onContextFail(),
    });
    return () => engine.dispose();
  }, [quality]);

  return <div ref={host} className="vb-canvas" aria-hidden="true" />;
}
