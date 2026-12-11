// Entrada del chunk 3D del banco de pruebas: SceneRoot + controladores de prueba.

import SceneRoot from '../engine/SceneRoot';
import type { QualityConfig } from '../engine/quality';
import { labControllers } from './labControllers';

export default function LabScene({ quality, onContextFail }: { quality: QualityConfig; onContextFail: () => void }) {
  return <SceneRoot quality={quality} controllers={labControllers} onContextFail={onContextFail} />;
}
