// Entrada del chunk 3D de la landing (three, geometría, materiales y controladores). Se carga diferido, después
// de detectar el tier: nada de esto entra en el JS inicial.

import SceneRoot from './engine/SceneRoot';
import type { QualityConfig } from './engine/quality';
import type { ControllerFactory } from './engine/Stage';
import { heroController } from './controllers/hero';

/** Un controlador por etapa (M3 suma la Mac y M4 el comparador). */
const controllers: Record<string, ControllerFactory> = { hero: heroController };

export default function Scene3D({ quality, onContextFail }: { quality: QualityConfig; onContextFail: () => void }) {
  return <SceneRoot quality={quality} controllers={controllers} onContextFail={onContextFail} />;
}
