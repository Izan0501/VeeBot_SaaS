// Motor 3D imperativo (ADR-17): un WebGLRenderer de three sobre un único canvas fijo, sin React Three Fiber.
// Hace a mano lo que antes hacía R3F: ciclo de vida del contexto, resize, pixel ratio y limpieza.
//
// Cada ranura de etapa se dibuja en su rectángulo con scissor; el rectángulo sale de offsets cacheados, así
// que el render no lee layout. El reloj es FrameDriver: solo se dibuja cuando alguna vista quedó sucia.

import { ACESFilmicToneMapping, BoxGeometry, InstancedMesh, Mesh, PerspectiveCamera, Scene, WebGLRenderer, type Material } from 'three';
import { createAssets, type Assets } from '../three/assets';
import type { MatKey, MatLevel } from '../three/materials';
import { debugEnabled, resetDebugInfo, setDebugHooks, setDebugInfo, setLastDispose } from './debug';
import { createStudioEnvironment } from './environment';
import { FpsMonitor, type Step } from './fpsMonitor';
import { addTask, requestRender, setRenderer, type Frame } from './FrameDriver';
import type { QualityConfig } from './quality';
import { addStageLights, StageRuntime, type ControllerFactory, type Rect, type RuntimeEffects } from './Stage';
import { getSlots, subscribeSlots } from './stageSlots';

export interface EngineOptions {
  quality: QualityConfig;
  /** Controlador de cada etapa, por id de ranura. */
  getController: (id: string) => ControllerFactory | undefined;
  /** WebGL perdido sin recuperación en 3 s: la landing pasa a `data-no3d`. */
  onContextFail: () => void;
}

/**
 * Exposición calibrada. El prototipo usaba 1.02 con three r158; desde r163 la iluminación por entorno de
 * three es ~8 % más oscura. Con 1.12 la diferencia contra capturas del prototipo baja de 55 a 19 niveles en
 * 12 regiones (Landing_Motor3D → Paridad). `?exposure=` la reemplaza en modo debug, para volver a calibrar.
 */
const EXPOSURE = 1.12;
const RESIZE_DEBOUNCE_MS = 100;
const CONTEXT_RESTORE_MS = 3000;

const query = (name: string): string | null => (debugEnabled() ? new URLSearchParams(location.search).get(name) : null);

/** Motores vivos, en `window` para que sobreviva a la recarga en caliente de este módulo: QA de fugas. */
const live: Set<Engine3D> = ((window as unknown as { __vbEngines?: Set<Engine3D> }).__vbEngines ??= new Set());

/**
 * Rectángulo de una vista en píxeles de dispositivo, con el origen abajo a la izquierda (el de WebGL). Cada
 * borde se redondea por separado: el ancho no cambia con la posición y dos vistas vecinas no dejan hueco.
 */
function deviceRect(r: Rect, dpr: number, bufferH: number): Rect {
  const x0 = Math.round(r.x * dpr);
  const x1 = Math.round((r.x + r.w) * dpr);
  const y0 = Math.round(r.y * dpr);
  const y1 = Math.round((r.y + r.h) * dpr);
  return { x: x0, y: bufferH - y1, w: x1 - x0, h: y1 - y0 };
}

export class Engine3D {
  private readonly opts: EngineOptions;
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: WebGLRenderer;
  private readonly ro: ResizeObserver;
  private readonly effects: RuntimeEffects;
  private readonly stages = new Map<string, StageRuntime>();
  /** `null` con `?adapt=0` (debug): calidad fija, para capturas de paridad en máquinas sin GPU. */
  private readonly monitor: FpsMonitor | null;
  private readonly offSlots: () => void;
  private readonly offTask: () => void;
  private env: ReturnType<typeof createStudioEnvironment> | null = null;
  private assets: Assets | null = null;
  private matLevel: MatLevel;
  /** Tope de pixel ratio que fija el monitor (empieza en el del tier). El real es min(tope, devicePixelRatio). */
  private dprCap: number;
  private dpr = 1;
  private dprQuery: MediaQueryList | null = null;
  /** Tamaño CSS del canvas y búfer de dibujo en píxeles de dispositivo (redondeado como lo hace three). */
  private size = { w: 0, h: 0 };
  private buffer = { w: 0, h: 0 };
  private sizeDirty = false;
  /** Vistas del cuadro anterior, en píxeles de dispositivo: se limpian antes de dibujar (clear por vista). */
  private prev: { id: string; d: Rect }[] = [];
  /** Cambia en cada reconstrucción o desmontaje: invalida las compilaciones asíncronas pendientes. */
  private generation = 0;
  private lost = false;
  private disposed = false;
  private lostTimer = 0;
  private resizeTimer = 0;
  /** Cancela la precompilación ociosa pendiente, si la hay. */
  private cancelWarm: (() => void) | null = null;
  private renders = 0;
  /** Cambios que aplicó el monitor, para QA. */
  private readonly adaptLog: string[] = [];
  private readonly born = performance.now();

  constructor(host: HTMLElement, opts: EngineOptions) {
    this.opts = opts;
    const q = opts.quality;

    // Canvas propio: si se reutilizara el del montaje anterior (StrictMode, recarga en caliente), traería su
    // contexto ya liberado. Cada motor crea el suyo y lo saca del DOM al desmontarse.
    this.canvas = document.createElement('canvas');
    host.appendChild(this.canvas);
    this.renderer = new WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: q.antialias, powerPreference: 'high-performance', stencil: false });
    // Lo que R3F configuraba por defecto: ACES y salida sRGB (la de three desde r152), fondo transparente.
    this.renderer.toneMapping = ACESFilmicToneMapping;
    const exposure = Number(query('exposure'));
    this.renderer.toneMappingExposure = exposure > 0 && exposure < 3 ? exposure : EXPOSURE;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = false;
    // Las métricas se reinician por cuadro (no por vista) para sumar los draw calls de todas las vistas.
    this.renderer.info.autoReset = false;

    this.dprCap = q.dpr;
    this.matLevel = q.physical === 'full' ? 'full' : q.physical === 'glass' ? 'glass' : 'none';
    this.effects = { idle: q.idle !== 'off', glare: q.glare === 'animated' };
    this.monitor = query('adapt') === '0' ? null : new FpsMonitor();

    // Tamaño inicial (una lectura al montar, fuera del loop) y después solo por ResizeObserver, con debounce.
    const r = host.getBoundingClientRect();
    this.resize(r.width, r.height);
    this.applyPendingSize();
    this.ro = new ResizeObserver((entries) => {
      const box = entries[entries.length - 1]?.contentRect;
      if (!box) return;
      window.clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => this.resize(box.width, box.height), RESIZE_DEBOUNCE_MS);
    });
    this.ro.observe(host);
    this.watchDpr();

    this.canvas.addEventListener('webglcontextlost', this.onLost);
    this.canvas.addEventListener('webglcontextrestored', this.onRestored);

    this.buildScene();
    this.offSlots = subscribeSlots(this.sync);
    this.offTask = addTask('update', this.update);
    setRenderer(this.render);
    live.add(this);
    setDebugInfo(this.info);
    setDebugHooks({ loseContext: this.loseContextForQa, adapt: (step) => this.adapt(step, performance.now()) });
  }

  // ── Escena ──────────────────────────────────────────────────────────────────

  /**
   * Entorno (una vez por carga), geometrías y materiales (una vez por tier) y, después, las etapas cercanas.
   * Cada fase va en su propia tarea: así ninguna bloquea el hilo principal mucho tiempo seguido. Si el motor se
   * desmonta o se reconstruye en el medio, la generación cambia y las fases pendientes no corren.
   */
  private buildScene(): void {
    const q = this.opts.quality;
    const gen = ++this.generation;
    const next = (fn: () => void) => window.setTimeout(() => gen === this.generation && !this.disposed && !this.lost && fn(), 0);
    const envParam = Number(query('env'));
    const envSize = envParam === 256 || envParam === 512 ? envParam : q.envSize;
    this.env = envSize ? createStudioEnvironment(this.renderer, envSize) : null;
    next(() => {
      this.assets = createAssets(q, this.env?.texture ?? null);
      this.assets.materials.level = this.matLevel;
      next(this.sync);
    });
  }

  /** Libera todo lo de GPU de la escena. Las pantallas DOM vuelven a su estado sin transform. */
  private teardownScene(): void {
    this.generation++;
    this.cancelWarm?.();
    this.cancelWarm = null;
    this.stages.forEach((s) => s.dispose());
    this.stages.clear();
    this.assets?.dispose();
    this.assets = null;
    this.env?.dispose();
    this.env = null;
    this.prev = [];
  }

  /** Crea las etapas que entraron en el margen de precarga y quita las que se desregistraron. */
  private readonly sync = (): void => {
    const assets = this.assets;
    if (!assets || this.lost || this.disposed) return;
    const slots = getSlots();
    for (const slot of slots) {
      if (!slot.near || this.stages.has(slot.id)) continue;
      const factory = this.opts.getController(slot.id);
      if (!factory) continue;
      const rt = new StageRuntime(slot, this.env?.texture ?? null, this.effects);
      rt.controller = factory(rt, assets);
      this.stages.set(slot.id, rt);
      // Compilar antes de mostrar: la etapa (cuerpo y pantallas DOM) aparece cuando sus shaders están listos.
      // Si la compilación fallara, se muestra igual: nunca queda una etapa invisible para siempre.
      const gen = this.generation;
      void this.renderer
        .compileAsync(rt.scene, rt.camera)
        .catch(() => undefined)
        .then(() => {
          if (gen !== this.generation || this.disposed) return;
          rt.ready = true;
          rt.dirty = true;
          requestRender();
          this.scheduleWarmUp();
        });
    }
    for (const [id, rt] of this.stages) {
      if (!slots.some((s) => s.id === id)) {
        rt.dispose();
        this.stages.delete(id);
      }
    }
  };

  /**
   * Precompila, en un momento ocioso, todos los niveles de material creados (también los de etapas que todavía
   * no se acercaron): así el monitor puede bajarlos o subirlos sin compilar shaders en medio del scroll.
   */
  private scheduleWarmUp(): void {
    const assets = this.assets;
    if (!assets || this.cancelWarm) return;
    const gen = this.generation;
    // Safari no tiene requestIdleCallback: se aproxima con un timeout.
    const idle = (fn: () => void): (() => void) => {
      if (typeof window.requestIdleCallback === 'function') {
        const id = window.requestIdleCallback(fn, { timeout: 2000 });
        return () => window.cancelIdleCallback(id);
      }
      const id = window.setTimeout(fn, 500);
      return () => window.clearTimeout(id);
    };
    this.cancelWarm = idle(() => {
      if (gen !== this.generation || this.disposed || !this.assets) return;
      // La escena de precompilación usa las mismas luces que las etapas: los programas tienen que coincidir.
      const scene = new Scene();
      addStageLights(scene, this.env !== null);
      const box = new BoxGeometry(0.01, 0.01, 0.01);
      const seen = new Set<Material>();
      for (const level of assets.materials.levels) {
        for (const m of assets.materials.all(level)) {
          if (seen.has(m)) continue;
          seen.add(m);
          scene.add(new Mesh(box, m));
        }
        // Las teclas son una InstancedMesh: su programa compila con instancing.
        scene.add(new InstancedMesh(box, assets.materials.get('macKeys', level), 1));
      }
      const camera = new PerspectiveCamera(24, 1, 1, 400);
      void this.renderer
        .compileAsync(scene, camera)
        .catch(() => undefined)
        .then(() => {
          scene.traverse((o) => (o as InstancedMesh).isInstancedMesh && (o as InstancedMesh).dispose());
          scene.clear();
          box.dispose();
        });
    });
  }

  /** Cambia de nivel de material por referencia: los materiales ya existen y sus programas ya compilaron. */
  private setMaterialLevel(level: MatLevel): void {
    const assets = this.assets;
    if (!assets || level === this.matLevel) return;
    this.matLevel = level;
    assets.materials.level = level;
    for (const rt of this.stages.values()) {
      rt.scene.traverse((o) => {
        const key = o.userData.matKey as MatKey | undefined;
        if (key && (o as Mesh).isMesh) (o as Mesh).material = assets.materials.get(key);
      });
      rt.dirty = true;
    }
    requestRender();
  }

  // ── Tamaño y pixel ratio ───────────────────────────────────────────────────

  private targetDpr(): number {
    return Math.max(1, Math.min(window.devicePixelRatio || 1, this.dprCap));
  }

  /**
   * Tamaño o pixel ratio nuevos. Se aplican al principio del próximo render y nunca después de dibujar: al
   * cambiar el búfer, el canvas se borra y se vería un cuadro vacío.
   */
  private resize(w: number, h: number): void {
    if (this.disposed || w <= 0 || h <= 0) return;
    this.size = { w, h };
    this.sizeDirty = true;
    requestRender();
  }

  private applyPendingSize(): void {
    if (!this.sizeDirty) return;
    this.sizeDirty = false;
    const { w, h } = this.size;
    this.dpr = this.targetDpr();
    // Una sola reasignación del búfer (setPixelRatio + setSize harían dos). El estilo CSS no se toca.
    this.renderer.setDrawingBufferSize(w, h, this.dpr);
    this.buffer = { w: Math.floor(w * this.dpr), h: Math.floor(h * this.dpr) };
    // El búfer se borró: no hay nada del cuadro anterior que limpiar y todas las vistas se redibujan.
    this.prev = [];
    this.stages.forEach((s) => (s.dirty = true));
  }

  /** devicePixelRatio cambia sin resize al mover la ventana a otra pantalla: se vigila con una media query. */
  private watchDpr(): void {
    this.dprQuery?.removeEventListener('change', this.onDprChange);
    this.dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    this.dprQuery.addEventListener('change', this.onDprChange);
  }

  private readonly onDprChange = (): void => {
    if (this.disposed) return;
    this.watchDpr();
    this.sizeDirty = true;
    requestRender();
  };

  // ── Loop ──────────────────────────────────────────────────────────────────

  /** Paso `update` del driver: rectángulos, progresos y lógica de cada etapa. */
  private readonly update = (frame: Frame): boolean => {
    if (this.lost || !this.assets) return false;
    let active = false;
    let dirty = false;
    for (const rt of this.stages.values()) {
      if (rt.step(frame)) active = true;
      if (rt.dirty && rt.ready && rt.slot.visible) dirty = true;
    }
    if (dirty) requestRender();
    return active;
  };

  /** Render: limpia lo del cuadro anterior y dibuja cada vista visible en su rectángulo alineado al píxel. */
  private readonly render = (frame: Frame): void => {
    if (this.lost || this.disposed) return;
    this.applyPendingSize();
    const r = this.renderer;
    const dpr = this.dpr;
    const { w: BW, h: BH } = this.buffer;
    r.info.reset();
    r.setScissorTest(true);

    const views: { rt: StageRuntime; d: Rect }[] = [];
    for (const rt of this.stages.values()) {
      if (!rt.ready || !rt.slot.visible) {
        rt.screens.forEach((s) => s.update(rt.camera, rt.persp, false));
        continue;
      }
      const d = deviceRect(rt.rect, dpr, BH);
      if (d.w <= 0 || d.h <= 0 || d.x >= BW || d.x + d.w <= 0 || d.y >= BH || d.y + d.h <= 0) continue;
      views.push({ rt, d });
    }

    // three multiplica por el pixel ratio y redondea: pasar píxeles de dispositivo / dpr da el valor exacto.
    // Clear por vista: primero lo dibujado en el cuadro anterior (las vistas se mueven con el scroll)…
    for (const { d } of this.prev) {
      r.setScissor(d.x / dpr, d.y / dpr, d.w / dpr, d.h / dpr);
      r.clear();
    }
    // …y después cada vista en su rectángulo, con viewport y scissor iguales.
    for (const { rt, d } of views) {
      r.setViewport(d.x / dpr, d.y / dpr, d.w / dpr, d.h / dpr);
      r.setScissor(d.x / dpr, d.y / dpr, d.w / dpr, d.h / dpr);
      r.clear();
      // render() actualiza las matrices de la escena y de la cámara, que las pantallas DOM usan a continuación.
      r.render(rt.scene, rt.camera);
      let moving = false;
      for (const s of rt.screens) if (s.update(rt.camera, rt.persp, true)) moving = true;
      rt.screens.forEach((s) => s.setMoving(moving));
      // Si algo se movió, un cuadro más: ahí queda quieto, se apaga `will-change` y la pantalla se ve nítida.
      if (moving) requestRender();
      rt.dirty = false;
    }
    this.prev = views.map(({ rt, d }) => ({ id: rt.slot.id, d }));
    r.setScissorTest(false);
    this.renders++;
    if (this.monitor && frame.chained) this.adapt(this.monitor.sample(frame.interval), frame.now);
  };

  /**
   * Ajuste en runtime (sección 6.2): baja DPR → materiales → efectos y sube en el orden inverso. Nunca toca la
   * geometría. Los cambios de DPR se aplican al principio del cuadro siguiente.
   */
  private adapt(step: Step, now: number): void {
    if (step === 0 || !this.assets) return;
    const q = this.opts.quality;
    const levels = this.assets.materials.levels;
    const li = levels.indexOf(this.matLevel);
    let change = '';
    if (step === -1) {
      if (this.dpr > 1) {
        this.dprCap = Math.max(1, this.dpr - 0.5);
        change = `dpr ${this.targetDpr()}`;
      } else if (li < levels.length - 1) {
        this.setMaterialLevel(levels[li + 1]!);
        change = `materiales ${this.matLevel}`;
      } else if (this.effects.idle || this.effects.glare) {
        this.effects.idle = this.effects.glare = false;
        change = 'efectos off';
      }
    } else {
      const idle = q.idle !== 'off';
      const glare = q.glare === 'animated';
      const ceiling = Math.max(1, Math.min(window.devicePixelRatio || 1, q.dpr));
      if ((idle && !this.effects.idle) || (glare && !this.effects.glare)) {
        this.effects.idle = idle;
        this.effects.glare = glare;
        change = 'efectos on';
      } else if (li > 0) {
        this.setMaterialLevel(levels[li - 1]!);
        change = `materiales ${this.matLevel}`;
      } else if (this.dpr < ceiling) {
        this.dprCap = Math.min(q.dpr, this.dpr + 0.5);
        change = `dpr ${this.targetDpr()}`;
      }
    }
    if (!change) return;
    if (change.startsWith('dpr')) this.sizeDirty = true;
    requestRender();
    this.monitor?.applied(step);
    this.adaptLog.push(`${((now - this.born) / 1000).toFixed(1)} s · ${this.monitor?.fps} fps → ${change}`);
    if (this.adaptLog.length > 12) this.adaptLog.shift();
  }

  // ── Contexto WebGL ─────────────────────────────────────────────────────────

  private readonly onLost = (e: Event): void => {
    // preventDefault: le dice al navegador que vamos a querer restaurarlo.
    e.preventDefault();
    this.lost = true;
    this.teardownScene();
    this.lostTimer = window.setTimeout(() => this.opts.onContextFail(), CONTEXT_RESTORE_MS);
  };

  private readonly onRestored = (): void => {
    window.clearTimeout(this.lostTimer);
    this.lost = false;
    // three ya reinició su estado (su listener se registró antes); la escena se reconstruye entera.
    this.buildScene();
    this.sizeDirty = true;
    requestRender();
  };

  private readonly loseContextForQa = (restoreAfterMs?: number): void => {
    const ext = this.renderer.getContext().getExtension('WEBGL_lose_context');
    if (!ext) return;
    ext.loseContext();
    if (restoreAfterMs !== undefined) window.setTimeout(() => ext.restoreContext(), restoreAfterMs);
  };

  // ── QA ────────────────────────────────────────────────────────────────────

  private readonly info = (): Record<string, unknown> => {
    const r = this.renderer;
    return {
      tier: this.opts.quality.tier,
      dpr: this.dpr,
      buffer: [this.buffer.w, this.buffer.h],
      materials: this.matLevel,
      effects: { ...this.effects },
      adapt: this.monitor !== null,
      adaptLog: [...this.adaptLog],
      fps: this.monitor?.fps ?? 0,
      renders: this.renders,
      lost: this.lost,
      calls: r.info.render.calls,
      triangles: r.info.render.triangles,
      programs: r.info.programs?.length ?? 0,
      geometries: r.info.memory.geometries,
      textures: r.info.memory.textures,
      views: this.prev.map(({ id, d }) => ({ id, ...d })),
      stages: [...this.stages.values()].map((s) => ({ id: s.slot.id, visible: s.slot.visible, ready: s.ready, progress: +s.progress.toFixed(3) })),
    };
  };

  // ── Desmontaje ─────────────────────────────────────────────────────────────

  /** Idempotente. Libera GPU, listeners, observers y timers, y suelta el contexto de inmediato. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    window.clearTimeout(this.resizeTimer);
    window.clearTimeout(this.lostTimer);
    this.ro.disconnect();
    this.dprQuery?.removeEventListener('change', this.onDprChange);
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.offSlots();
    this.offTask();
    setRenderer(null);
    this.teardownScene();
    // Para QA: lo que quedó en GPU después de liberar la escena (tiene que ser 0 en todo).
    const m = this.renderer.info.memory;
    setLastDispose({ geometries: m.geometries, textures: m.textures, programs: this.renderer.info.programs?.length ?? 0 });
    this.renderer.dispose();
    // Sin esto el contexto queda vivo hasta que pase el recolector: en StrictMode habría dos a la vez.
    this.renderer.forceContextLoss();
    this.canvas.remove();
    live.delete(this);
    resetDebugInfo();
  }
}
