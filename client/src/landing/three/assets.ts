// Recursos 3D de la landing: se crean una sola vez por tier y se comparten entre todas las vistas.

import type { Texture } from 'three';
import type { QualityConfig } from '../engine/quality';
import { buildMac, createMacGeometry, disposeMacGeometry, type MacModel } from './mac';
import { createMaterials, type MaterialCatalog, type PhoneVariant } from './materials';
import { buildPhone, createPhoneGeometry, disposePhoneGeometry, type PhoneModel } from './phone';

export interface Assets {
  quality: QualityConfig;
  materials: MaterialCatalog;
  phone: (variant: PhoneVariant) => PhoneModel;
  mac: () => MacModel;
  dispose: () => void;
}

export function createAssets(quality: QualityConfig, env: Texture | null): Assets {
  const materials = createMaterials(quality, env);
  const phoneGeo = createPhoneGeometry(quality);
  let macGeo: ReturnType<typeof createMacGeometry> | null = null;
  return {
    quality,
    materials,
    phone: (variant) => buildPhone(phoneGeo, materials, variant),
    // La Mac se genera recién cuando alguien la pide (la sección de métricas está más abajo).
    mac: () => buildMac((macGeo ??= createMacGeometry(quality)), materials),
    dispose: () => {
      disposePhoneGeometry(phoneGeo);
      if (macGeo) disposeMacGeometry(macGeo);
      materials.dispose();
    },
  };
}
