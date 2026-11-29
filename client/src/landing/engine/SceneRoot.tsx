// Un solo <Canvas> fijo para toda la landing (ADR-16). Cada ranura de etapa se dibuja en su rectángulo
// con scissor; el rectángulo sale de offsets cacheados, así que el render no lee layout.
// El reloj es FrameDriver: el canvas usa frameloop="never" y solo se dibuja cuando una vista quedó sucia.

import { Canvas, advance, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { WebGLRenderer } from 'three';
import { createAssets } from '../three/assets';
import { debugEnabled, setDebugInfo } from './debug';
import { createStudioEnvironment } from './environment';
import { addTask, requestRender, setRenderer, type Frame } from './FrameDriver';
import type { QualityConfig } from './quality';
import { StageRuntime, type ControllerFactory, type RuntimeEffects } from './Stage';
import { getSlots, subscribeSlots } from './stageSlots';

export interface SceneRootProps {
  quality: QualityConfig;
  controllers: Record<string, ControllerFactory>;
  /** WebGL perdido sin recuperación: la landing pasa a `data-no3d`. */
  onContextFail: () => void;
}

/** Monitor de rendimiento propio: solo cuenta cuadros consecutivos (el render bajo demanda deja huecos). */
class FpsMonitor {
  private samples: number[] = [];
  private lowWindows = 0;
  private highWindows = 0;
  private last = 0;
  fps = 0;

  /** Devuelve -1 para bajar un escalón, +1 para subir, 0 para quedarse (con histéresis). */
  sample(now: number): -1 | 0 | 1 {
    const d = now - this.last;
    this.last = now;
    if (d <= 0 || d > 100) return 0;
    this.samples.push(d);
    if (this.samples.length < 60) return 0;
    const avg = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
    this.samples = [];
    this.fps = Math.round(1000 / avg);
    if (this.fps < 45) {
      this.lowWindows++;
      this.highWindows = 0;
    } else if (this.fps > 57) {
      this.highWindows++;
      this.lowWindows = 0;
    } else {
      this.lowWindows = this.highWindows = 0;
    }
    if (this.lowWindows >= 2) {
      this.lowWindows = 0;
      return -1;
    }
    if (this.highWindows >= 4) {
      this.highWindows = 0;
      return 1;
    }
    return 0;
  }
}

function Engine({ quality, controllers, onContextFail }: SceneRootProps) {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const setDpr = useThree((s) => s.setDpr);
  const stagesRef = useRef(new Map<string, StageRuntime>());
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const effects = useRef<RuntimeEffects>({ idle: quality.idle !== 'off', glare: quality.glare === 'animated' }).current;
  const monitor = useRef(new FpsMonitor()).current;
  const dprRef = useRef(Math.min(window.devicePixelRatio || 1, quality.dpr));
  const renders = useRef(0);

  // Recursos únicos: entorno (una vez por carga) y geometrías/materiales (una vez por tier).
  useEffect(() => {
    const renderer = gl as WebGLRenderer;
    renderer.autoClear = false;
    // Las métricas se reinician por cuadro (no por vista) para sumar los draw calls de todas las vistas.
    renderer.info.autoReset = false;
    // `?env=256|512` (QA, solo en modo debug): fuerza el tamaño del PMREM para comparar contra el prototipo.
    const envParam = debugEnabled() ? Number(new URLSearchParams(location.search).get('env')) : 0;
    const envSize = envParam === 256 || envParam === 512 ? envParam : quality.envSize;
    const env = envSize ? createStudioEnvironment(renderer, envSize) : null;
    const assets = createAssets(quality, env?.texture ?? null);
    const stages = stagesRef.current;

    const sync = (): void => {
      const slots = getSlots();
      for (const slot of slots) {
        if (!slot.near || stages.has(slot.id)) continue;
        const factory = controllers[slot.id];
        if (!factory) continue;
        const rt = new StageRuntime(slot, env?.texture ?? null, effects);
        rt.controller = factory(rt, assets);
        stages.set(slot.id, rt);
        // Compilar antes de mostrar, para que el primer scroll no se trabe.
        void renderer.compileAsync(rt.scene, rt.camera).then(() => {
          rt.ready = true;
          rt.dirty = true;
          requestRender();
        });
      }
      for (const [id, rt] of stages) {
        if (!slots.some((s) => s.id === id)) {
          rt.dispose();
          stages.delete(id);
        }
      }
    };
    sync();
    const offSlots = subscribeSlots(sync);

    const offTask = addTask('update', (frame: Frame) => {
      let active = false;
      let dirty = false;
      for (const rt of stages.values()) {
        if (rt.step(frame)) active = true;
        if (rt.dirty && rt.ready && rt.slot.visible) dirty = true;
      }
      if (dirty) requestRender();
      return active;
    });
    setRenderer((frame) => advance(frame.now));

    const onLost = (e: Event): void => {
      e.preventDefault();
      lostTimer = window.setTimeout(onContextFail, 3000);
    };
    const onRestored = (): void => {
      window.clearTimeout(lostTimer);
      requestRender();
    };
    let lostTimer = 0;
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    setDebugInfo(() => ({
      tier: quality.tier,
      dpr: dprRef.current,
      fps: monitor.fps,
      renders: renders.current,
      canvases: document.querySelectorAll('canvas').length,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      programs: renderer.info.programs?.length ?? 0,
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
      stages: [...stages.values()].map((s) => ({ id: s.slot.id, visible: s.slot.visible, ready: s.ready, progress: +s.progress.toFixed(3) })),
    }));

    return () => {
      offSlots();
      offTask();
      setRenderer(null);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      window.clearTimeout(lostTimer);
      stages.forEach((s) => s.dispose());
      stages.clear();
      assets.dispose();
      env?.dispose();
    };
  }, [gl, quality, controllers, effects, monitor, onContextFail]);

  // Render manual (prioridad 1): limpia una vez y dibuja cada vista visible en su rectángulo.
  useFrame((state) => {
    const renderer = state.gl;
    const H = sizeRef.current.height;
    renderer.info.reset();
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    renderers: for (const rt of stagesRef.current.values()) {
      if (!rt.ready || !rt.slot.visible) {
        rt.screens.forEach((s) => s.update(rt.camera, rt.persp, false));
        continue renderers;
      }
      const { x, y, w, h } = rt.rect;
      if (y + h <= 0 || y >= H || w <= 0 || h <= 0) continue;
      rt.scene.updateMatrixWorld();
      rt.camera.updateMatrixWorld();
      renderer.setViewport(x, H - y - h, w, h);
      renderer.setScissor(x, H - y - h, w, h);
      renderer.render(rt.scene, rt.camera);
      let moving = false;
      for (const s of rt.screens) if (s.update(rt.camera, rt.persp, true)) moving = true;
      rt.screens.forEach((s) => s.setMoving(moving));
      rt.dirty = false;
    }
    renderer.setScissorTest(false);
    renders.current++;

    // Ajuste en runtime: solo DPR y efectos, con histéresis. La geometría no se toca.
    const step = monitor.sample(performance.now());
    if (step === -1) {
      if (dprRef.current > 1) {
        dprRef.current = Math.max(1, dprRef.current - 0.5);
        setDpr(dprRef.current);
      } else {
        effects.idle = false;
        effects.glare = false;
      }
      requestRender();
    } else if (step === 1 && dprRef.current < quality.dpr) {
      dprRef.current = Math.min(quality.dpr, dprRef.current + 0.5);
      setDpr(dprRef.current);
      requestRender();
    }
  }, 1);

  return null;
}

/**
 * Exposición calibrada. El prototipo usaba 1.02 con three r158; desde r163 la iluminación por entorno de
 * three es ~8 % más oscura (dirección del reflejo con pow4(roughness), muestreo nuevo del PMREM). Con 1.12 la
 * diferencia total contra capturas del prototipo baja de 55 a 19 niveles en 12 regiones (hero, comparador y
 * Mac; Landing_Motor3D → Paridad). `?exposure=` la reemplaza en modo debug, para volver a calibrar.
 */
const EXPOSURE = 1.12;
function exposure(): number {
  const q = debugEnabled() ? Number(new URLSearchParams(location.search).get('exposure')) : 0;
  return q > 0 && q < 3 ? q : EXPOSURE;
}

export default function SceneRoot(props: SceneRootProps) {
  const { quality } = props;
  return (
    <div className="vb-canvas" aria-hidden="true">
      <Canvas
        frameloop="never"
        // El canvas es fijo: no hace falta que R3F lo re-mida en cada scroll (hacía un getBoundingClientRect
        // 50 ms después de cada desplazamiento, un reflow forzado). Los cambios de tamaño siguen por ResizeObserver.
        resize={{ scroll: false }}
        dpr={[1, quality.dpr]}
        gl={{ alpha: true, antialias: quality.antialias, powerPreference: 'high-performance', stencil: false }}
        onCreated={({ gl }) => {
          gl.toneMappingExposure = exposure();
          gl.setClearColor(0x000000, 0);
          requestRender();
        }}
      >
        <Engine {...props} />
      </Canvas>
    </div>
  );
}
