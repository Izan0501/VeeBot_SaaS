// MacBook Pro 14" procedural (312.6 × 221.2 mm), portada de `buildMac` del prototipo.

import { BoxGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, Object3D, PlaneGeometry, type BufferGeometry } from 'three';
import type { QualityConfig } from '../engine/quality';
import type { MatKey, MaterialCatalog } from './materials';
import { flatRounded, slab, type Segments } from './shapes';

export const MAC = { W: 31.26, D: 22.12, H: 0.68, LH: 21.5, LT: 0.42, screenW: 29.9, screenCss: { w: 1440, h: 944 } } as const;
const { W, D, H, LH, LT } = MAC;

const KB = { w: 26.5, d: 11.6 };
const KB_Z = -D / 2 + 1.1 + KB.d / 2;
const ROWS = [
  { h: 0.62, keys: [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
  { h: 1, keys: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2] },
  { h: 1, keys: [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5] },
  { h: 1, keys: [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25] },
  { h: 1, keys: [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.75] },
  { h: 1, keys: [1, 1, 1, 1.25, 5.5, 1.25, 1, 1, 1, 1] },
];

export interface MacGeometry {
  base: BufferGeometry;
  keyWell: BufferGeometry;
  key: BufferGeometry;
  /** Tier bajo: el teclado entero en un bloque. */
  keyBlock: BufferGeometry | null;
  grill: BufferGeometry;
  padRim: BufferGeometry;
  pad: BufferGeometry;
  cut: BufferGeometry;
  hinge: BufferGeometry;
  lid: BufferGeometry;
  lidGlass: BufferGeometry;
  shadow: BufferGeometry;
  keyMatrices: Matrix4[];
}

export function createMacGeometry(q: QualityConfig): MacGeometry {
  const seg: Segments = { curve: q.curveSegments, bevel: q.bevelSegments };
  const base = slab(W, D, 0.95, H, 0.1, 5, seg);
  base.rotateX(-Math.PI / 2);
  const key = slab(1, 1, 0.12, 0.1, 0, 5, seg);
  key.rotateX(-Math.PI / 2);
  const lid = slab(W, LH, 0.95, LT, 0.06, 4, seg);

  // Teclado: matrices de cada tecla con las filas reales
  const u = (KB.w - 0.7) / 15;
  const gap = 0.13;
  const keyMatrices: Matrix4[] = [];
  const z0 = KB_Z - KB.d / 2 + 0.38;
  let z = z0;
  for (const r of ROWS) {
    const sum = r.keys.reduce((a, b) => a + b, 0);
    let x = (-sum * u) / 2;
    const kd = r.h * u - gap;
    for (const k of r.keys) {
      const kw = k * u - gap;
      keyMatrices.push(new Matrix4().makeScale(kw, 1, kd).setPosition(x + (k * u) / 2, 0.07, z + kd / 2));
      x += k * u;
    }
    z += r.h * u;
  }
  let keyBlock: BufferGeometry | null = null;
  if (q.keyboard === 'block') {
    // Mismo volumen que las filas de teclas, centrado donde caen (se ubica luego en KB_Z).
    keyBlock = new BoxGeometry(KB.w - 0.8, 0.1, z - z0);
    keyBlock.translate(0, 0, (z0 + z) / 2 - KB_Z);
  }

  return {
    base,
    keyWell: flatRounded(KB.w, KB.d, 0.3, q.curveSegments),
    key,
    keyBlock,
    grill: new PlaneGeometry(0.86, KB.d),
    padRim: flatRounded(13.5, 8.1, 0.34, q.curveSegments),
    pad: flatRounded(13.42, 8.02, 0.3, q.curveSegments),
    cut: new BoxGeometry(5.4, 0.1, 0.18),
    hinge: new CylinderGeometry(0.3, 0.3, W * 0.82, 24),
    lid,
    lidGlass: slab(W - 0.14, LH - 0.14, 0.88, 0.02, 0, 5, seg),
    shadow: new PlaneGeometry(44, 33),
    keyMatrices,
  };
}

export function disposeMacGeometry(g: MacGeometry): void {
  const { keyMatrices: _m, keyBlock, ...rest } = g;
  void _m;
  keyBlock?.dispose();
  Object.values(rest).forEach((x) => x.dispose());
}

export interface MacModel {
  group: Group;
  /** Grupo de la tapa: su `rotation.x` abre o cierra la Mac. */
  lid: Group;
  screen: Object3D;
  shadow: Mesh;
}

export function buildMac(g: MacGeometry, mats: MaterialCatalog): MacModel {
  const group = new Group();
  const base = new Group();
  group.add(base);
  const tag = <T extends Mesh>(o: T, key: MatKey): T => {
    // La clave permite cambiar el material de nivel sin recrear nada (monitor de rendimiento).
    o.userData.matKey = key;
    return o;
  };
  const add = (geo: BufferGeometry, key: MatKey, x = 0, y = 0, z = 0, parent: Object3D = base): Mesh => {
    const o = tag(new Mesh(geo, mats.get(key)), key);
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  };

  add(g.base, 'macAluminum', 0, -H / 2, 0);
  add(g.keyWell, 'macKeyWell', 0, 0.012, KB_Z);
  if (g.keyBlock) {
    add(g.keyBlock, 'macKeys', 0, 0.07, KB_Z);
  } else {
    const keys = tag(new InstancedMesh(g.key, mats.get('macKeys'), g.keyMatrices.length), 'macKeys');
    g.keyMatrices.forEach((m, i) => keys.setMatrixAt(i, m));
    keys.instanceMatrix.needsUpdate = true;
    base.add(keys);
  }
  for (const side of [-1, 1]) {
    const grill = add(g.grill, 'macGrill', side * (KB.w / 2 + 0.92), 0.012, KB_Z);
    grill.rotation.x = -Math.PI / 2;
  }
  add(g.padRim, 'macPadRim', 0, 0.012, D / 2 - 4.6);
  add(g.pad, 'macPad', 0, 0.03, D / 2 - 4.6);
  add(g.cut, 'macCut', 0, -0.08, D / 2 - 0.02);
  add(g.hinge, 'macHinge', 0, -0.02, -D / 2 + 0.28).rotation.z = Math.PI / 2;

  const lid = new Group();
  lid.position.set(0, 0.22, -D / 2 + 0.28);
  group.add(lid);
  add(g.lid, 'macAluminum', 0, LH / 2, 0, lid);
  add(g.lidGlass, 'lidGlass', 0, LH / 2, LT / 2 - 0.001, lid);
  const screen = new Object3D();
  screen.position.set(0, 0.98 + 9.8, LT / 2 + 0.02);
  lid.add(screen);

  const shadow = add(g.shadow, 'shadowMac', 0, -H - 0.02, 0, group);
  shadow.rotation.x = -Math.PI / 2;
  return { group, lid, screen, shadow };
}
