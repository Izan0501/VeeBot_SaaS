// Pantallas DOM proyectadas con la cámara de su vista: la matemática exacta de `Stage.draw` del prototipo.
// El texto sigue siendo DOM (nítido, seleccionable, accesible); solo se escribe `transform` si la matriz cambió.

import { Matrix4, type Object3D, type PerspectiveCamera } from 'three';

const EPS = 1e-4;

export class ScreenProjector {
  readonly el: HTMLElement;
  readonly obj: Object3D;
  private readonly s: number;
  private readonly m = new Matrix4();
  private readonly c = new Matrix4();
  private readonly l = new Matrix4();
  private readonly last = new Float64Array(16);
  private has = false;
  private shown = false;
  private moving = false;
  /** Lo apaga la lógica de la etapa (p. ej. la tapa de la Mac cerrada). */
  hidden = false;

  constructor(el: HTMLElement, obj: Object3D, worldW: number, cssW: number, cssH: number) {
    this.el = el;
    this.obj = obj;
    this.s = worldW / cssW;
    el.style.width = `${cssW}px`;
    el.style.height = `${cssH}px`;
    el.style.marginLeft = `${-cssW / 2}px`;
    el.style.marginTop = `${-cssH / 2}px`;
  }

  /**
   * Proyecta la pantalla. Requiere `camera.matrixWorldInverse` y `obj.matrixWorld` actualizados en este cuadro.
   * `persp` es la perspectiva CSS del contenedor: (alto / 2) / tan(fov / 2).
   */
  update(camera: PerspectiveCamera, persp: number, visible: boolean): boolean {
    const show = visible && !this.hidden;
    if (show !== this.shown) {
      this.shown = show;
      this.el.style.visibility = show ? 'visible' : 'hidden';
    }
    if (!show) return false;
    const s = this.s;
    this.l.makeScale(s, -s, s);
    this.c.makeScale(1 / s, -1 / s, 1 / s);
    this.c.setPosition(0, 0, persp);
    this.m.copy(this.c).multiply(camera.matrixWorldInverse).multiply(this.obj.matrixWorld).multiply(this.l);
    const e = this.m.elements;
    let changed = !this.has;
    if (!changed) {
      for (let k = 0; k < 16; k++) {
        if (Math.abs(e[k]! - this.last[k]!) > EPS * Math.max(1, Math.abs(e[k]!))) {
          changed = true;
          break;
        }
      }
    }
    if (!changed) return false;
    this.has = true;
    let str = 'matrix3d(';
    for (let k = 0; k < 16; k++) {
      this.last[k] = e[k]!;
      str += (k ? ',' : '') + e[k]!.toFixed(6);
    }
    this.el.style.transform = `${str})`;
    return true;
  }

  /** Devuelve el elemento a su estado DOM (sin transform ni visibilidad inline): lo usa el modo no3d. */
  reset(): void {
    this.el.style.transform = '';
    this.el.style.visibility = '';
    this.el.style.willChange = '';
    this.has = this.shown = this.moving = false;
  }

  /** `will-change` solo mientras se mueve: se apaga cuando la vista queda quieta. */
  setMoving(moving: boolean): void {
    if (moving === this.moving) return;
    this.moving = moving;
    this.el.style.willChange = moving ? 'transform' : 'auto';
  }
}
