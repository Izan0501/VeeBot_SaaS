// iPhone Pro procedural (70.6 × 146.6 × 8.25 mm; 1 unidad = 1 cm), portado de `buildPhone` del prototipo.
// Las geometrías se crean una vez por tier y las comparten los dos iPhone (hero y comparador).

import { BoxGeometry, CylinderGeometry, Group, Mesh, Object3D, PlaneGeometry, type BufferGeometry } from 'three';
import type { QualityConfig } from '../engine/quality';
import type { MatKey, MaterialCatalog, PhoneVariant } from './materials';
import { slab, type Segments } from './shapes';

export const PHONE = { W: 7.06, H: 14.66, D: 0.825, R: 1.14, screenW: 6.62, screenCss: { w: 390, h: 844 } } as const;
const { W, H, D, R } = PHONE;

export interface PhoneGeometry {
  body: BufferGeometry;
  front: BufferGeometry;
  back: BufferGeometry;
  btn: Record<'action' | 'volume' | 'power' | 'control', BufferGeometry>;
  band: BufferGeometry;
  port: BufferGeometry;
  plate: BufferGeometry;
  lensOuter: BufferGeometry;
  lensRing: BufferGeometry;
  lensGlass: BufferGeometry;
  lensCoat: BufferGeometry;
  flash: BufferGeometry;
  lidar: BufferGeometry;
  mic: BufferGeometry;
  shadow: BufferGeometry;
}

export function createPhoneGeometry(q: QualityConfig): PhoneGeometry {
  const seg: Segments = { curve: q.curveSegments, bevel: q.bevelSegments };
  const radial = q.tier === 'low' ? 24 : 48;
  const radialSmall = q.tier === 'low' ? 16 : 32;
  const r = 0.72;
  const btn = (h: number) => slab(0.11, h, 0.05, 0.3, 0.025, 3, seg);
  return {
    body: slab(W, H, R, D, 0.15, 8, seg),
    front: slab(W - 0.14, H - 0.14, R - 0.07, 0.03, 0, 5, seg),
    back: slab(W - 0.16, H - 0.16, R - 0.08, 0.03, 0, 5, seg),
    btn: { action: btn(0.62), volume: btn(1.06), power: btn(1.72), control: btn(0.95) },
    band: new BoxGeometry(0.012, 0.1, D - 0.26),
    port: new BoxGeometry(1.4, 0.02, 0.32),
    plate: slab(3.54, 3.66, 0.94, 0.1, 0.035, 4, seg),
    lensOuter: new CylinderGeometry(r, r * 1.03, 0.17, radial),
    lensRing: new CylinderGeometry(r * 0.88, r * 0.88, 0.02, radial),
    lensGlass: new CylinderGeometry(r * 0.62, r * 0.62, 0.02, radial),
    lensCoat: new CylinderGeometry(r * 0.26, r * 0.26, 0.02, radialSmall),
    flash: new CylinderGeometry(0.3, 0.3, 0.03, radialSmall),
    lidar: new CylinderGeometry(0.28, 0.28, 0.03, radialSmall),
    mic: new CylinderGeometry(0.07, 0.07, 0.03, radialSmall),
    shadow: new PlaneGeometry(9.4, 17),
  };
}

export function disposePhoneGeometry(g: PhoneGeometry): void {
  const { btn, ...rest } = g;
  Object.values(btn).forEach((x) => x.dispose());
  Object.values(rest).forEach((x) => x.dispose());
}

export interface PhoneModel {
  group: Group;
  /** Ancla de la pantalla DOM: el centro del vidrio, apenas por delante. */
  screen: Object3D;
}

/** Arma un iPhone con geometrías y materiales compartidos: solo crea Mesh y grupos. */
export function buildPhone(g: PhoneGeometry, mats: MaterialCatalog, variant: PhoneVariant): PhoneModel {
  const group = new Group();
  const add = (geo: BufferGeometry, key: MatKey, x = 0, y = 0, z = 0, parent: Object3D = group): Mesh => {
    const o = new Mesh(geo, mats.get(key));
    // La clave permite cambiar el material de nivel sin recrear nada (monitor de rendimiento).
    o.userData.matKey = key;
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };
  const frame: MatKey = `${variant}.frame`;

  add(g.body, frame);
  add(g.front, 'phoneFront', 0, 0, D / 2 - 0.003);
  add(g.back, `${variant}.back`, 0, 0, -D / 2 + 0.003);

  // Botones y bandas de antena
  add(g.btn.action, frame, -W / 2 - 0.018, 4.42);
  add(g.btn.volume, frame, -W / 2 - 0.018, 3.02);
  add(g.btn.volume, frame, -W / 2 - 0.018, 1.68);
  add(g.btn.power, frame, W / 2 + 0.018, 2.32);
  add(g.btn.control, frame, W / 2 + 0.018, -2.05);
  for (const [bx, by] of [[-W / 2, 5.95], [W / 2, 5.95], [-W / 2, -5.95], [W / 2, -5.95]] as const) {
    add(g.band, 'phoneBand', bx + (bx > 0 ? 0.002 : -0.002), by);
  }
  add(g.port, 'phonePort', 0, -H / 2 - 0.001, 0);

  // Módulo de cámaras
  const cam = new Group();
  cam.position.set(-1.62, 5.26, -D / 2 - 0.012);
  group.add(cam);
  add(g.plate, `${variant}.plate`, 0, 0, -0.02, cam);
  for (const [lx, ly] of [[-0.82, 0.9], [-0.82, -0.9], [0.9, 0]] as const) {
    const lens = new Group();
    lens.position.set(lx, ly, -0.07);
    lens.rotation.x = Math.PI / 2;
    cam.add(lens);
    add(g.lensOuter, frame, 0, -0.07, 0, lens);
    add(g.lensRing, 'lensRing', 0, -0.156, 0, lens);
    add(g.lensGlass, 'lensGlass', 0, -0.164, 0, lens);
    add(g.lensCoat, 'lensCoat', 0, -0.172, 0, lens);
  }
  for (const [geo, key, dx, dy] of [[g.flash, 'flash', 1.15, 1.12], [g.lidar, 'lidar', 1.15, -1.12], [g.mic, 'mic', 0.28, 1.3]] as const) {
    add(geo, key, dx, dy, -0.082, cam).rotation.x = Math.PI / 2;
  }

  const screen = new Object3D();
  screen.position.z = D / 2 + 0.012;
  group.add(screen);
  add(g.shadow, 'shadowPhone', 0, 0, -1.6);
  return { group, screen };
}
