// Vista 3D de una ranura: escena, cámara, rectángulo en viewport (calculado, nunca leído del DOM),
// progreso suavizado y pantallas proyectadas. La lógica de cada sección vive en su `Controller`.

import { AmbientLight, DirectionalLight, HemisphereLight, PerspectiveCamera, Scene, type InstancedMesh, type Object3D, type Texture } from 'three';
import type { Assets } from '../three/assets';
import { debugState } from './debug';
import type { Frame } from './FrameDriver';
import { stickyRect, viewportRect } from './layout';
import { cssPerspective, dampFactor, pinProgress } from './math';
import { ScreenProjector } from './ProjectedScreen';
import { scroll } from './scrollStore';
import type { StageSlot } from './stageSlots';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Efectos que el monitor de rendimiento puede apagar en runtime (nunca la geometría). */
export interface RuntimeEffects {
  idle: boolean;
  glare: boolean;
}

export interface Controller {
  /** Actualiza poses y estado DOM de la etapa. Devuelve `true` si cambió algo que requiera render. */
  update(frame: Frame, stage: StageRuntime): boolean;
  /** `true` si anima por tiempo (reposo, intro, línea de tiempo) mientras está visible. */
  continuous?: (stage: StageRuntime) => boolean;
  dispose?: () => void;
}

export type ControllerFactory = (stage: StageRuntime, assets: Assets) => Controller;

/**
 * Iluminación del prototipo; sin entorno (tier bajo) se suma una hemisférica. La usan las etapas y la escena
 * de precompilación de materiales: tiene que ser idéntica para que los shaders compilados coincidan.
 */
export function addStageLights(scene: Scene, hasEnv: boolean): void {
  scene.add(new AmbientLight('#ffffff', 0.25));
  const key = new DirectionalLight('#ffffff', 1.5);
  key.position.set(-6, 12, 14);
  scene.add(key);
  if (!hasEnv) scene.add(new HemisphereLight('#e3ecec', '#2f383c', 1.6));
}

export class StageRuntime {
  readonly slot: StageSlot;
  readonly effects: RuntimeEffects;
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly screens: ScreenProjector[] = [];
  controller: Controller | null = null;
  /** Progreso suavizado (etapas *pinned*). */
  progress = 0;
  rect: Rect = { x: 0, y: 0, w: 0, h: 0 };
  persp = 0;
  ready = false;
  dirty = true;
  private lastX = 0;
  private lastY = 0;
  private lastW = 0;
  private lastH = 0;
  /** El primer cuadro toma el progreso real: una etapa creada a mitad de página no se suaviza desde 0. */
  private primed = false;

  constructor(slot: StageSlot, env: Texture | null, effects: RuntimeEffects) {
    this.slot = slot;
    this.effects = effects;
    this.camera = new PerspectiveCamera(slot.fov, 1, 1, 400);
    // El entorno va en cada material (envMap), no en scene.environment: ver materials.ts.
    addStageLights(this.scene, env !== null);
  }

  /** Registra una pantalla DOM (`[data-pl=name]` dentro de `.st-dom`). */
  addScreen(name: string, obj: Object3D, worldW: number, cssW: number, cssH: number): ScreenProjector | null {
    const el = this.slot.dom.querySelector<HTMLElement>(`[data-pl="${name}"]`);
    if (!el) return null;
    const p = new ScreenProjector(el, obj, worldW, cssW, cssH);
    this.screens.push(p);
    return p;
  }

  /** Paso `update` del driver: rectángulo, tamaño, progreso y lógica. Devuelve si sigue animando. */
  step(frame: Frame): boolean {
    const s = this.slot;
    this.rect = s.pinBox ? stickyRect(s.pinBox, s.box) : viewportRect(s.box);
    let active = false;

    // El canvas es fijo: si la vista solo se movió (la etapa entra o sale con la página) también hay que
    // redibujar, o el modelo queda atrás de sus pantallas DOM.
    if (this.rect.x !== this.lastX || this.rect.y !== this.lastY) {
      this.lastX = this.rect.x;
      this.lastY = this.rect.y;
      this.dirty = true;
    }

    if (this.rect.w !== this.lastW || this.rect.h !== this.lastH) {
      this.lastW = this.rect.w;
      this.lastH = this.rect.h;
      this.camera.aspect = this.rect.w / Math.max(1, this.rect.h);
      this.camera.updateProjectionMatrix();
      this.persp = cssPerspective(this.rect.h, this.camera.fov);
      s.dom.style.perspective = `${this.persp}px`;
      this.dirty = true;
    }

    const forced = debugState.progress[s.id];
    if (s.pinBox) {
      const target = forced ?? (scroll.poster && s.posterProgress !== undefined ? s.posterProgress : pinProgress(s.pinBox.top - scroll.y, s.pinBox.height, scroll.vh));
      const next = forced !== undefined || scroll.poster || !this.primed ? target : this.progress + (target - this.progress) * dampFactor(frame.dt);
      if (Math.abs(target - next) > 0.0004) active = true;
      // El progreso por sí solo no ensucia la vista: lo decide el controlador, según cambie o no la pose.
      this.progress = Math.abs(target - next) <= 0.0004 ? target : next;
      // Antes de la primera medición la caja está en 0: ese cuadro no cuenta.
      if (s.pinBox.height > 0) this.primed = true;
    }

    if (this.controller && s.near) {
      if (this.controller.update(frame, this)) this.dirty = true;
      if (s.visible && this.controller.continuous?.(this)) active = true;
    }
    return active;
  }

  /**
   * Libera la etapa. Geometrías y materiales son de `assets` y se liberan con ellos; lo único propio de la etapa
   * en GPU son los búferes de instancias (teclado de la Mac). Las pantallas vuelven a su estado DOM.
   */
  dispose(): void {
    this.controller?.dispose?.();
    this.scene.traverse((o) => (o as InstancedMesh).isInstancedMesh && (o as InstancedMesh).dispose());
    this.screens.forEach((s) => s.reset());
    this.screens.length = 0;
    this.scene.clear();
  }
}
