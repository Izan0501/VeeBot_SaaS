// Catálogo de materiales compartidos, por tier. Valores portados literalmente del prototipo
// (`M()` = Standard metálico, `P()` = Physical con clearcoat). Un material por aspecto, nunca por mesh.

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

/** Qué materiales Physical se conservan por tier: `full` todos, `glass` solo vidrio frontal y lentes. */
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

export interface PhoneMaterials {
  frame: Material;
  back: Material;
  plate: Material;
}

export interface MaterialCatalog {
  shared: Record<keyof typeof PHYSICAL_SPECS | keyof typeof STANDARD_SPECS, Material>;
  phone: Record<PhoneVariant, PhoneMaterials>;
  macGrill: Material;
  shadowPhone: Material;
  shadowMac: Material;
  dispose: () => void;
}

export function createMaterials(q: QualityConfig, env: Texture | null): MaterialCatalog {
  const physical = (name: string): Kind => (q.physical === 'full' || (q.physical === 'glass' && GLASS.has(name)) ? 'physical' : 'standard');
  const all: Material[] = [];
  const textures: Texture[] = [];
  const keep = <T extends Material>(m: T): T => {
    all.push(m);
    return m;
  };

  const shared = {} as MaterialCatalog['shared'];
  for (const [name, spec] of Object.entries(PHYSICAL_SPECS)) shared[name as keyof typeof PHYSICAL_SPECS] = keep(make(physical(name), spec, q, env));
  for (const [name, spec] of Object.entries(STANDARD_SPECS)) shared[name as keyof typeof STANDARD_SPECS] = keep(make('standard', spec, q, env));

  const phone = {} as MaterialCatalog['phone'];
  for (const [variant, c] of Object.entries(PHONE_VARIANTS) as [PhoneVariant, (typeof PHONE_VARIANTS)[PhoneVariant]][]) {
    phone[variant] = {
      frame: keep(make('standard', M({ color: c.frame, roughness: 0.3, envMapIntensity: 1.15 }), q, env)),
      back: keep(make(physical('back'), P({ color: c.back, roughness: 0.52, metalness: 0.15, clearcoat: 0.25, clearcoatRoughness: 0.55, envMapIntensity: 0.85 }), q, env)),
      plate: keep(make(physical('plate'), P({ color: c.back, roughness: 0.22, metalness: 0.2, clearcoat: 0.7 }), q, env)),
    };
  }

  const grill = grillTexture();
  const shadow = shadowTexture(q.shadowRes);
  textures.push(grill, shadow);
  const macGrill = keep(new MeshStandardMaterial({ map: grill, envMap: env, metalness: q.envSize === 0 ? 0.5 : 0.85, roughness: 0.42 }));
  const shadowMat = (opacity: number) => keep(new MeshBasicMaterial({ map: shadow, transparent: true, opacity, depthWrite: false, toneMapped: false }));

  return {
    shared,
    phone,
    macGrill,
    shadowPhone: shadowMat(0.2),
    shadowMac: shadowMat(0.22),
    dispose: () => {
      all.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
