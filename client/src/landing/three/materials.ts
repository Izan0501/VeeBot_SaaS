// Catálogo de materiales compartidos, por tier. Valores portados literalmente del prototipo
// (`M()` = Standard metálico, `P()` = Physical con clearcoat). Un material por aspecto, nunca por mesh.
//
// Niveles de material: `full` (Physical en todo, = prototipo), `glass` (Physical solo en vidrio y lentes) y
// `none` (Standard). Al arrancar se crean el nivel del tier y los inferiores, para que el monitor de rendimiento
// pueda bajar (y volver a subir) sin crear materiales en runtime. Los que no cambian entre niveles se comparten.

import { MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, type Material, type Texture } from 'three';
import type { QualityConfig } from '../engine/quality';
import { grillTexture, shadowTexture } from './textures';

type Kind = 'standard' | 'physical';

interface Spec {
  color: string;
  metalness?: number;
  roughness?: number;
  envMapIntensity?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  emissive?: string;
  emissiveIntensity?: number;
}

/** `M()` del prototipo: metalness 1, roughness .35 por defecto. */
const M = (s: Spec): Spec => ({ metalness: 1, roughness: 0.35, ...s });
/** `P()` del prototipo: metalness 0, roughness .1, clearcoat 1, clearcoatRoughness .08 por defecto. */
const P = (s: Spec): Spec => ({ metalness: 0, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08, ...s });
/** `new MeshStandardMaterial({...})` sin metalness explícito: 0. */
const S = (s: Spec): Spec => ({ metalness: 0, roughness: 1, ...s });

function make(kind: Kind, spec: Spec, q: QualityConfig, env: Texture | null): MeshStandardMaterial {
  const noEnv = q.envSize === 0;
  // Sin entorno (tier bajo), el metal puro se ve negro: se compensa con menos metalness y algo más de rugosidad.
  const metalness = noEnv ? Math.min(spec.metalness ?? 0, 0.5) : spec.metalness ?? 0;
  const roughness = noEnv ? Math.min(1, (spec.roughness ?? 1) + 0.1) : spec.roughness ?? 1;
  const base = {
    color: spec.color,
    metalness,
    roughness,
    // envMap explícito: desde three r163, con solo `scene.environment` se ignora el envMapIntensity del
    // material (se usa scene.environmentIntensity). El prototipo (r158) sí lo respetaba.
    envMap: env,
    envMapIntensity: spec.envMapIntensity ?? 1,
    emissive: spec.emissive ?? '#000000',
    emissiveIntensity: spec.emissiveIntensity ?? 1,
  };
  if (kind === 'physical') {
    return new MeshPhysicalMaterial({ ...base, clearcoat: spec.clearcoat ?? 0, clearcoatRoughness: spec.clearcoatRoughness ?? 0 });
  }
  return new MeshStandardMaterial(base);
}

export type MatLevel = 'full' | 'glass' | 'none';
/** De mayor a menor calidad. */
export const MAT_LEVELS: readonly MatLevel[] = ['full', 'glass', 'none'];

/** Qué materiales Physical se conservan en el nivel `glass`: vidrio frontal y lentes. */
const GLASS = new Set(['phoneFront', 'lensGlass', 'lensCoat', 'lidGlass']);

const PHYSICAL_SPECS = {
  phoneFront: P({ color: '#040506', roughness: 0.05, envMapIntensity: 0.9 }),
  lensGlass: P({ color: '#080c1a', roughness: 0.02, envMapIntensity: 2 }),
  lensCoat: P({ color: '#1c2c52', roughness: 0.02, envMapIntensity: 2.4 }),
  flash: P({ color: '#efe9d6', roughness: 0.08, emissive: '#fff4cf', emissiveIntensity: 0.25 }),
  lidar: P({ color: '#0e1012', roughness: 0.08, emissiveIntensity: 0 }),
  mic: P({ color: '#0d0f11', roughness: 0.08, emissiveIntensity: 0 }),
  macPad: P({ color: '#7f8487', metalness: 0.85, roughness: 0.34, clearcoat: 0.25, clearcoatRoughness: 0.5 }),
  lidGlass: P({ color: '#030405', roughness: 0.1, envMapIntensity: 0.22, clearcoat: 0.4 }),
} as const;

const STANDARD_SPECS = {
  phoneBand: S({ color: '#23292c', roughness: 0.6, metalness: 0.2 }),
  phonePort: S({ color: '#0a0c0d', roughness: 0.8 }),
  lensRing: S({ color: '#0b0d0f', roughness: 0.4, metalness: 0.6 }),
  macAluminum: M({ color: '#74797c', roughness: 0.36, envMapIntensity: 1.05 }),
  macKeyWell: S({ color: '#0f1214', roughness: 0.8, metalness: 0.2, envMapIntensity: 0.3 }),
  macKeys: S({ color: '#08090a', roughness: 0.46, metalness: 0, envMapIntensity: 0.22 }),
  macPadRim: S({ color: '#2b2f31', metalness: 0.6, roughness: 0.5 }),
  macCut: S({ color: '#2a2e30', roughness: 0.6 }),
  macHinge: S({ color: '#1c1f21', metalness: 0.9, roughness: 0.4 }),
} as const;

/** Variantes de color del iPhone: titanio natural (hero) y titanio azul (comparador). */
export const PHONE_VARIANTS = {
  natural: { frame: '#8d9592', back: '#6f7a78' },
  blue: { frame: '#33434a', back: '#3c4f57' },
} as const;
export type PhoneVariant = keyof typeof PHONE_VARIANTS;

type SharedKey = keyof typeof PHYSICAL_SPECS | keyof typeof STANDARD_SPECS;
export type MatKey = SharedKey | `${PhoneVariant}.${'frame' | 'back' | 'plate'}` | 'macGrill' | 'shadowPhone' | 'shadowMac';

export interface MaterialCatalog {
  /** Niveles creados al arrancar, de mayor a menor (el primero es el del tier). */
  readonly levels: readonly MatLevel[];
  /** Material de `key` en `level` (por defecto, el nivel en uso). */
  get(key: MatKey, level?: MatLevel): Material;
  /** Materiales distintos de un nivel, para precompilarlos antes de usarlos. */
  all(level: MatLevel): Material[];
  level: MatLevel;
  dispose(): void;
}

export function createMaterials(q: QualityConfig, env: Texture | null): MaterialCatalog {
  const levels = MAT_LEVELS.slice(MAT_LEVELS.indexOf(q.physical === 'full' ? 'full' : q.physical === 'glass' ? 'glass' : 'none'));
  const kindAt = (name: string, level: MatLevel): Kind => (level === 'full' || (level === 'glass' && GLASS.has(name)) ? 'physical' : 'standard');

  // Un material por (clave, tipo): si una clave es Standard en dos niveles, ambos comparten la misma instancia.
  const byKind = new Map<string, Material>();
  const one = (key: MatKey, kind: Kind, create: () => Material): Material => {
    const id = `${key}|${kind}`;
    let m = byKind.get(id);
    if (!m) {
      m = create();
      byKind.set(id, m);
    }
    return m;
  };

  const grill = grillTexture();
  const shadow = shadowTexture(q.shadowRes);
  const sets = new Map<MatLevel, Map<MatKey, Material>>();

  for (const level of levels) {
    const set = new Map<MatKey, Material>();
    for (const [name, spec] of Object.entries(PHYSICAL_SPECS)) {
      const kind = kindAt(name, level);
      set.set(name as MatKey, one(name as MatKey, kind, () => make(kind, spec, q, env)));
    }
    for (const [name, spec] of Object.entries(STANDARD_SPECS)) {
      set.set(name as MatKey, one(name as MatKey, 'standard', () => make('standard', spec, q, env)));
    }
    for (const [variant, c] of Object.entries(PHONE_VARIANTS) as [PhoneVariant, (typeof PHONE_VARIANTS)[PhoneVariant]][]) {
      const backKind = kindAt('back', level);
      const plateKind = kindAt('plate', level);
      set.set(`${variant}.frame`, one(`${variant}.frame`, 'standard', () => make('standard', M({ color: c.frame, roughness: 0.3, envMapIntensity: 1.15 }), q, env)));
      set.set(`${variant}.back`, one(`${variant}.back`, backKind, () => make(backKind, P({ color: c.back, roughness: 0.52, metalness: 0.15, clearcoat: 0.25, clearcoatRoughness: 0.55, envMapIntensity: 0.85 }), q, env)));
      set.set(`${variant}.plate`, one(`${variant}.plate`, plateKind, () => make(plateKind, P({ color: c.back, roughness: 0.22, metalness: 0.2, clearcoat: 0.7 }), q, env)));
    }
    set.set('macGrill', one('macGrill', 'standard', () => new MeshStandardMaterial({ map: grill, envMap: env, metalness: q.envSize === 0 ? 0.5 : 0.85, roughness: 0.42 })));
    const shadowMat = (opacity: number) => new MeshBasicMaterial({ map: shadow, transparent: true, opacity, depthWrite: false, toneMapped: false });
    set.set('shadowPhone', one('shadowPhone', 'standard', () => shadowMat(0.2)));
    set.set('shadowMac', one('shadowMac', 'standard', () => shadowMat(0.22)));
    sets.set(level, set);
  }

  const catalog: MaterialCatalog = {
    levels,
    level: levels[0]!,
    get(key, level = catalog.level) {
      const m = sets.get(level)?.get(key);
      if (!m) throw new Error(`Material ${key} sin nivel ${level}`);
      return m;
    },
    all: (level) => [...new Set(sets.get(level)?.values() ?? [])],
    dispose: () => {
      byKind.forEach((m) => m.dispose());
      grill.dispose();
      shadow.dispose();
    },
  };
  return catalog;
}
