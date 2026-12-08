// Capa del campo de partículas (ADR-18): el fondo translúcido y el canvas 2D, ambos DENTRO del <main> aislado de
// LandingLayout, detrás del contenido de las secciones y del canvas 3D. Va en un chunk diferido: se pide cuando el
// tier está detectado, igual que la escena 3D. `?field=0` lo apaga (para comparar con el fondo plano).

import { useEffect, useRef } from 'react';
import type { Tier } from '../engine/quality';
import { FieldEngine } from './FieldEngine';
import './field.css';

const off = new URLSearchParams(location.search).get('field') === '0';

export default function FieldLayer({ tier }: { tier: Tier }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = canvas.current;
    const host = cv?.parentElement;
    if (!cv || !host || off) return;
    let engine: FieldEngine;
    try {
      engine = new FieldEngine(cv, host, tier);
    } catch {
      // Sin canvas 2D: la landing queda como antes (secciones opacas).
      return;
    }
    return () => engine.dispose();
  }, [tier]);

  if (off) return null;
  return (
    <>
      <div className="vb vb-field-bg" aria-hidden="true" />
      <canvas ref={canvas} className="vb-field" aria-hidden="true" />
    </>
  );
}
