// Entorno de iluminación único: el `studio()` del prototipo (habitación + 5 lightboxes) calculado una
// sola vez con PMREM y compartido por todas las vistas (antes se calculaba una vez por etapa).

import { BackSide, BoxGeometry, Color, DoubleSide, Mesh, MeshBasicMaterial, PlaneGeometry, PMREMGenerator, Scene, type Texture, type WebGLRenderer } from 'three';

export function createStudioEnvironment(renderer: WebGLRenderer, size: 256 | 512): { texture: Texture; dispose: () => void } {
  const s = new Scene();
  const disposables: { dispose: () => void }[] = [];
  const room = new Mesh(new BoxGeometry(40, 24, 40), new MeshBasicMaterial({ color: new Color(0.34, 0.39, 0.41), side: BackSide }));
  disposables.push(room.geometry, room.material);
  s.add(room);
  const box = (w: number, h: number, x: number, y: number, z: number, intensity: number, tint = '#ffffff'): void => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(tint).multiplyScalar(intensity), side: DoubleSide }));
    disposables.push(m.geometry, m.material);
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  box(22, 12, 0, 11, 2, 9);
  box(5, 18, -18, 2, 7, 12);
  box(3, 18, 18, 2, 4, 7, '#cfeee8');
  box(26, 4, 0, -2, 19, 2.4);
  box(14, 8, 2, 3, -19, 2.2, '#ffe2cc');

  const pm = new PMREMGenerator(renderer);
  const target = pm.fromScene(s, 0.025, 0.1, 100, { size });
  pm.dispose();
  disposables.forEach((d) => d.dispose());
  return { texture: target.texture, dispose: () => target.dispose() };
}
