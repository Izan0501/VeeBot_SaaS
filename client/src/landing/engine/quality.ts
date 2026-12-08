// Niveles de calidad (ADR-16, Landing_Motor3D). El tier alto reproduce el prototipo.

export type Tier = 'low' | 'mid' | 'high';

export interface QualityConfig {
  tier: Tier;
  /** Pixel ratio máximo del canvas. */
  dpr: number;
  antialias: boolean;
  /** `full`: Physical en todo (prototipo) · `glass`: solo vidrio frontal y lentes · `none`: Standard. */
  physical: 'full' | 'glass' | 'none';
  /** Tamaño del PMREM del entorno; 0 = sin entorno (luces direccional + hemisférica). */
  envSize: 0 | 256 | 512;
  curveSegments: number;
  /** Segmentos de bisel del marco del iPhone (el resto de las piezas escala en proporción). */
  bevelSegments: number;
  keyboard: 'keys' | 'block';
  /** Resolución de la textura de la sombra de contacto; 0 = imagen estática sin degradado dinámico. */
  shadowRes: number;
  /** Qué pantallas DOM se montan. */
  screens: 'all' | 'visible';
  /** Brillo del vidrio: animado con la rotación, fijo, o apagado. */
  glare: 'animated' | 'static';
  /** Balanceo en reposo y seguimiento del puntero. */
  idle: 'full' | 'reduced' | 'off';
  /** Hojas de CV del hero. */
  cvSheets: boolean;
}

export const QUALITY: Record<Tier, QualityConfig> = {
  low: {
    tier: 'low', dpr: 1, antialias: false, physical: 'none', envSize: 0,
    curveSegments: 8, bevelSegments: 2, keyboard: 'block', shadowRes: 0,
    screens: 'visible', glare: 'static', idle: 'off', cvSheets: false,
  },
  mid: {
    tier: 'mid', dpr: 1.5, antialias: true, physical: 'glass', envSize: 256,
    curveSegments: 16, bevelSegments: 4, keyboard: 'keys', shadowRes: 128,
    screens: 'all', glare: 'static', idle: 'reduced', cvSheets: true,
  },
  high: {
    tier: 'high', dpr: 2, antialias: true, physical: 'full', envSize: 512,
    curveSegments: 28, bevelSegments: 8, keyboard: 'keys', shadowRes: 256,
    screens: 'all', glare: 'animated', idle: 'full', cvSheets: true,
  },
};

const TIERS: readonly Tier[] = ['low', 'mid', 'high'];
const isTier = (v: unknown): v is Tier => typeof v === 'string' && (TIERS as readonly string[]).includes(v);

/** `?tier=low|mid|high` fuerza el tier (QA en cualquier build). */
export function forcedTier(search: string = location.search): Tier | null {
  const v = new URLSearchParams(search).get('tier');
  return isTier(v) ? v : null;
}

interface NavigatorHints {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}

/**
 * Heurística síncrona, antes de crear el canvas: memoria, núcleos, ahorro de datos y puntero táctil.
 * Sirve de piso mientras llega la detección por GPU.
 */
export function heuristicTier(): Tier {
  const nav = navigator as Navigator & NavigatorHints;
  if (nav.connection?.saveData) return 'low';
  const mem = nav.deviceMemory ?? 8;
  const cores = nav.hardwareConcurrency ?? 8;
  const coarse = matchMedia('(pointer: coarse)').matches;
  if (mem <= 2 || cores <= 2) return 'low';
  if (coarse || mem <= 4 || cores <= 4) return 'mid';
  return 'high';
}

/**
 * Detección por GPU con detect-gpu (benchmarks servidos desde /gpu-benchmarks, sin pedidos a terceros).
 * Recibe el contexto de prueba para que detect-gpu no cree uno propio.
 * El resultado nunca supera la heurística: un teléfono con GPU potente sigue en `mid`.
 */
export async function detectTier(glContext: WebGLRenderingContext): Promise<{ tier: Tier; source: 'query' | 'gpu' | 'heuristic'; gpu?: string }> {
  const forced = forcedTier();
  if (forced) return { tier: forced, source: 'query' };
  const base = heuristicTier();
  try {
    const { getGPUTier } = await import('detect-gpu');
    const r = await getGPUTier({ benchmarksURL: '/gpu-benchmarks', glContext });
    const byGpu: Tier = r.tier >= 3 ? 'high' : r.tier === 2 ? 'mid' : 'low';
    const tier = TIERS[Math.min(TIERS.indexOf(byGpu), TIERS.indexOf(base))] ?? base;
    return { tier, source: 'gpu', gpu: r.gpu };
  } catch {
    return { tier: base, source: 'heuristic' };
  }
}

/** Tier para lo que no necesita WebGL (el campo de partículas) cuando no hay sonda: forzado o heurístico. */
export const fallbackTier = (): Tier => forcedTier() ?? heuristicTier();

/** Expone el tier en `<html data-tier>` para CSS y QA. */
export function applyTier(tier: Tier): void {
  document.documentElement.dataset.tier = tier;
}

/** Al desmontar la landing: el atributo no debe quedar en otras rutas. */
export function clearTier(): void {
  delete document.documentElement.dataset.tier;
}

export const lowerTier = (t: Tier): Tier => TIERS[Math.max(0, TIERS.indexOf(t) - 1)] ?? 'low';
export const higherTier = (t: Tier): Tier => TIERS[Math.min(TIERS.length - 1, TIERS.indexOf(t) + 1)] ?? 'high';
