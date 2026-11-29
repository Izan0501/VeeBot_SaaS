// Arranque del motor para una ruta con etapas 3D (la landing y el banco de pruebas): driver de scroll, QA,
// sonda WebGL y detección de tier. Al desmontar deja el documento como estaba.
//
// Orden: startDriver → (carga completa y hilo ocioso) sonda → detectTier (asíncrona) → applyTier → calidad
// lista para montar SceneRoot.
// Si la ruta se desmonta antes de que termine la detección, solo se libera la sonda.

import { useCallback, useEffect, useState } from 'react';
import { installDebug } from './debug';
import { requestRender, startDriver, stopDriver, wake } from './FrameDriver';
import { QUALITY, applyTier, clearTier, detectTier, type QualityConfig } from './quality';
import { probeWebGL, releaseProbe, setNo3d } from './webgl';

export interface EngineBoot {
  /** Calidad del tier detectado; `null` mientras se detecta. */
  quality: QualityConfig | null;
  /** Sin WebGL (o perdido sin recuperación): las pantallas se muestran planas. */
  no3d: boolean;
  /** Para `SceneRoot`: el contexto se perdió y no volvió. */
  onContextFail: () => void;
}

/**
 * Corre `fn` cuando la página terminó de cargar y el hilo principal está ocioso. La primera creación de un
 * contexto WebGL es síncrona y cara (arranca el proceso de GPU: 1.45 s con SwiftShader y CPU 4×); hacerla
 * durante el render inicial bloqueaba la interacción. Devuelve la función que la cancela.
 */
function afterLoadIdle(fn: () => void): () => void {
  let cancel = () => {};
  const idle = () => {
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(fn, { timeout: 2500 });
      cancel = () => window.cancelIdleCallback(id);
    } else {
      const id = window.setTimeout(fn, 200);
      cancel = () => window.clearTimeout(id);
    }
  };
  if (document.readyState === 'complete') idle();
  else {
    window.addEventListener('load', idle, { once: true });
    cancel = () => window.removeEventListener('load', idle);
  }
  return () => cancel();
}

export function useEngineBoot(onDebugChange?: () => void): EngineBoot {
  const [quality, setQuality] = useState<QualityConfig | null>(null);
  const [no3d, setNo3dState] = useState(false);

  useEffect(() => {
    let alive = true;
    startDriver({ smooth: true });
    installDebug(() => {
      requestRender();
      wake(4);
      onDebugChange?.();
    });
    const cancelBoot = afterLoadIdle(() => {
      const probe = probeWebGL();
      if (!probe) {
        setNo3d(true);
        setNo3dState(true);
        return;
      }
      void detectTier(probe).then(({ tier }) => {
        releaseProbe(probe);
        if (!alive) return;
        applyTier(tier);
        setQuality(QUALITY[tier]);
      });
    });
    return () => {
      alive = false;
      cancelBoot();
      stopDriver();
      setNo3d(false);
      clearTier();
    };
    // `onDebugChange` es fijo por ruta: el arranque corre una sola vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onContextFail = useCallback(() => {
    setNo3d(true);
    setNo3dState(true);
  }, []);

  return { quality, no3d, onContextFail };
}
