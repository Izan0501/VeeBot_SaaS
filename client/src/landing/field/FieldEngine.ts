// Motor del campo de partículas de fondo (ADR-18). Un canvas 2D fijo detrás del contenido: los datos de los CVs
// flotan sueltos en el hero y se ordenan a medida que se recorre la página (tabla, órbita sobre la Mac…). El mouse
// aparta y conecta puntos, y el scroll deja una estela según la profundidad de cada partícula.
//
// Presupuestos (los mismos del motor 3D):
//   · el reloj es FrameDriver (fase `write`): no hay requestAnimationFrame propio;
//   · ninguna lectura de layout dentro del loop: las zonas y el <main> salen del layout cacheado, el tamaño del
//     canvas de un ResizeObserver y el puntero de `scroll.pointer`;
//   · nada se asigna por cuadro (typed arrays y búferes de salida compartidos);
//   · tier bajo y movimiento reducido: sin cuadros en reposo (se dibuja solo con scroll o resize);
//   · un regulador propio baja la cantidad dibujada si el costo del campo pasa su presupuesto.

import { setDebugSection } from '../engine/debug';
import { addTask, wake, type Frame } from '../engine/FrameDriver';
import { layoutVersion, track, type Box } from '../engine/layout';
import { clamp, sm } from '../engine/math';
import type { Tier } from '../engine/quality';
import { scroll } from '../engine/scrollStore';
import { COLOR_SPLIT, FIELD_QUALITY, INTRO_S, MOBILE_W, PALETTE, RAMP, type FieldQuality } from './config';
import { shapes, SIDE_BLOCK_BITS, STATES, type FxEnv, type Pair, type ShapeFx, type StateDef, type View } from './states';
import { getZones, zoneRevision, type FieldState, type Zone } from './zones';

/** Sin entradas (scroll, puntero) durante este tiempo el movimiento ambiente baja a `idleFps`; pasado `DEEP_IDLE_MS`, a la mitad. */
const IDLE_MS = 2500;
const DEEP_IDLE_MS = 10000;
/** Cuadros seguidos sobre el presupuesto antes de bajar la cantidad, y seguidos con holgura antes de subirla. */
const GOV_DOWN = 40;
const GOV_UP = 300;
const GOV_MIN = 0.35;
/** Líneas del mouse a las partículas cercanas. */
const NEAR_MAX = 26;
const REACH2 = 150 * 150;
const PUSH_R = 140;
const RESIZE_DEBOUNCE_MS = 120;

/** Generador determinista (Lehmer): mismas partículas en cada carga y en cada captura. */
function rng(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export class FieldEngine {
  private readonly cv: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly q: FieldQuality;
  private readonly tier: Tier;
  /** Sin deriva ni resortes: tier bajo, movimiento reducido o `?poster=1`. */
  private readonly still: boolean;
  private readonly ro: ResizeObserver;
  private readonly mo: MutationObserver;
  private readonly main: { box: Box; untrack: () => void };
  private readonly offTask: () => void;

  private disposed = false;
  private built = false;
  private dark: boolean;
  private v: View = { W: 0, H: 0, mobile: false };
  private dpr = 1;
  private pending: { w: number; h: number } | null = null;
  private rebuildTimer = 0;
  private buildId = 0;

  // Partículas (struct of arrays). Agrupadas por color: cada grupo es un tramo contiguo.
  private n = 0;
  private x = new Float32Array(0);
  private y = new Float32Array(0);
  private vx = new Float32Array(0);
  private vy = new Float32Array(0);
  private z = new Float32Array(0);
  private size = new Float32Array(0);
  private ph = new Float32Array(0);
  private page = new Uint8Array(0);
  private readonly start = [0, 0, 0, 0];
  private readonly len = [0, 0, 0, 0];
  /**
   * Umbral de cada partícula, uniforme en [0, 1): se dibuja la que tenga `thr < gov`. El regulador baja `gov` y
   * quita partículas de todas las zonas y de todos los colores por igual (con un tramo al final de cada grupo, una
   * forma con color por lado o por rasgo —la cabeza— perdería justo ciertos rasgos).
   */
  private thr = new Float32Array(0);
  private drawnN = 0;
  /** Partículas que vuelven a dibujarse tras subir `gov`: las de umbral en [snapLo, snapHi) se ubican en su objetivo. */
  private snapLo = 0;
  private snapHi = 0;
  private snapAll = true;
  /** Parámetros de cada forma por partícula (2 floats), sembrados al armar. */
  private readonly params = new Map<FieldState, Float32Array>();

  // Zonas ordenadas por su posición en la página.
  private ordered: Zone[] = [];
  private seq: StateDef[] = [];
  private seqParams: Float32Array[] = [];
  private orderKey = -1;

  // Dibujo
  private readonly out: Pair = new Float64Array(2);
  private readonly out2: Pair = new Float64Array(2);
  private readonly near = new Float32Array(NEAR_MAX * 2);
  private readonly st = new Float64Array(7);
  private readonly env: FxEnv = { W: 0, H: 0, dark: false, additive: false, pal: PALETTE.light, grow: 1, mouseOn: false, px: 0, py: 0, font: 'system-ui, sans-serif' };
  private font = 'system-ui, sans-serif';
  private dirty = true;
  private drawn = false;
  private born = 0;
  private lastDraw = 0;
  private lastY = 0;
  private lastCx = 0;
  private lastCy = 0;
  private lastInput = 0;
  private intro = 0;

  // Regulador
  private gov = 1;
  private cost = 0;
  private over = 0;
  private under = 0;
  private frames = 0;
  private lastS = 0;

  constructor(cv: HTMLCanvasElement, host: HTMLElement, tier: Tier) {
    const ctx = cv.getContext('2d');
    if (!ctx) throw new Error('canvas 2D no disponible');
    this.cv = cv;
    this.ctx = ctx;
    this.tier = tier;
    this.q = FIELD_QUALITY[tier];
    this.still = this.q.still || scroll.reducedMotion || scroll.poster;
    this.dark = document.documentElement.classList.contains('dark');
    this.main = track('field:main', host);
    // La tipografía de la landing, para lo que las formas escriben sobre el canvas (se lee una vez: no es del loop).
    this.font = getComputedStyle(host.querySelector('.vb') ?? host).fontFamily || this.font;

    this.ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (!r) return;
      const w = Math.round(r.width);
      const h = Math.round(r.height);
      if (this.built && w === this.v.W && h === this.v.H) return;
      this.pending = { w, h };
      if (!this.built) this.apply();
      else {
        clearTimeout(this.rebuildTimer);
        this.rebuildTimer = window.setTimeout(() => this.apply(), RESIZE_DEBOUNCE_MS);
      }
    });
    this.ro.observe(cv);

    this.mo = new MutationObserver(() => {
      const dark = document.documentElement.classList.contains('dark');
      if (dark === this.dark) return;
      this.dark = dark;
      this.dirty = true;
      wake(2);
    });
    this.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    // Las secciones son translúcidas solo mientras el campo está vivo (field.css).
    document.documentElement.dataset.field = this.tier;
    this.offTask = addTask('write', this.tick);
    setDebugSection('field', this.info);
  }

  // ── Armado ────────────────────────────────────────────────────────────────────────────────────────────────

  /** Toma el tamaño pendiente: redimensiona el búfer y vuelve a sembrar las partículas. Corre al montar y tras un resize. */
  private apply(): void {
    const size = this.pending;
    if (!size || this.disposed || size.w === 0 || size.h === 0) return;
    this.pending = null;
    const { w, h } = size;
    const mobile = w < MOBILE_W;
    this.v = { W: w, H: h, mobile };
    this.dpr = Math.min(window.devicePixelRatio || 1, this.q.dprCap);
    this.cv.width = Math.round(w * this.dpr);
    this.cv.height = Math.round(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const n = this.q.count[mobile ? 1 : 0];
    if (n !== this.n) {
      this.n = n;
      this.x = new Float32Array(n);
      this.y = new Float32Array(n);
      this.vx = new Float32Array(n);
      this.vy = new Float32Array(n);
      this.z = new Float32Array(n);
      this.size = new Float32Array(n);
      this.ph = new Float32Array(n);
      this.page = new Uint8Array(n);
      this.thr = new Float32Array(n);
    }
    const rnd = rng(7);
    for (let i = 0; i < n; i++) {
      const z = 0.45 + rnd() * 0.75;
      this.z[i] = z;
      this.size[i] = 0.8 + z * 1.7;
      this.ph[i] = rnd() * 6.28;
      this.page[i] = i % 55 === 0 ? 1 : 0;
    }
    const rt = rng(11);
    for (let i = 0; i < n; i++) this.thr[i] = rt();
    let from = 0;
    for (let g = 0; g < 4; g++) {
      const end = g === 3 ? n : Math.round(n * COLOR_SPLIT[g]!);
      this.start[g] = from;
      this.len[g] = end - from;
      from = end;
    }
    this.syncActive();
    this.params.clear();
    this.buildId++;
    this.orderKey = -1;
    this.snapAll = true;
    this.dirty = true;
    this.drawn = false;
    this.built = true;
    wake(2);
  }

  private syncActive(): void {
    let c = 0;
    for (let i = 0; i < this.n; i++) if (this.thr[i]! < this.gov) c++;
    this.drawnN = c;
  }

  private paramsFor(state: FieldState): Float32Array {
    let p = this.params.get(state);
    if (p) return p;
    p = new Float32Array(this.n * 2);
    const def = STATES[state];
    const rnd = rng(31 + state.length * 17);
    for (let i = 0; i < this.n; i++) def.seed(i, rnd, this.v, p, i * 2);
    this.params.set(state, p);
    return p;
  }

  /** Rehace el orden de las zonas cuando se registra o se quita una, o cuando el layout se midió de nuevo. */
  private refreshZones(): void {
    const key = zoneRevision() * 1_000_003 + layoutVersion() * 31 + this.buildId + shapes.rev * 7;
    if (key === this.orderKey) return;
    this.orderKey = key;
    this.ordered = [...getZones()].sort((a, b) => a.box.top - b.box.top);
    const resolved = this.ordered.map((z) => this.resolve(z.state));
    this.seq = resolved.map((s) => STATES[s]);
    this.seqParams = resolved.map((s) => this.paramsFor(s));
    this.dirty = true;
  }

  /**
   * Forma que de verdad se usa para `state`: las que tienen chunk propio piden su carga la primera vez y mientras no
   * llegan (o si fallan, o no alcanzan las partículas) la zona toma su `fallback`.
   */
  private resolve(state: FieldState): FieldState {
    const d = STATES[state];
    if (!d.load) return state;
    if (d.minN && this.n < d.minN) return d.fallback!;
    if (!d.requested) {
      d.requested = true;
      d.load().then(
        (fx: ShapeFx) => {
          d.fx = fx;
          shapes.rev++;
          this.dirty = true;
          wake(2);
        },
        () => undefined,
      );
    }
    if (!d.fx) return d.fallback!;
    if (d.setupN !== this.n) {
      d.setupN = this.n;
      d.fx.setup(this.n);
    }
    return state;
  }

  // ── Reloj ─────────────────────────────────────────────────────────────────────────────────────────────────

  private readonly tick = (frame: Frame): boolean => {
    if (this.disposed || !this.built) return false;
    this.refreshZones();
    const zs = this.ordered;
    const y = scroll.y;
    const vh = scroll.vh;

    // Con ninguna zona en pantalla (secciones sin migrar, que son opacas) no hay nada que dibujar.
    let visible = false;
    for (let i = 0; i < zs.length; i++) {
      const t = zs[i]!.box.top - y;
      if (t < vh && t + zs[i]!.box.height > 0) {
        visible = true;
        break;
      }
    }
    if (!visible) {
      if (this.drawn) {
        this.ctx.clearRect(0, 0, this.v.W, this.v.H);
        this.drawn = false;
      }
      this.lastY = y;
      return false;
    }

    const ptr = scroll.pointer;
    const pointerMoved = this.q.pointer && !this.still && ptr.on && (ptr.cx !== this.lastCx || ptr.cy !== this.lastCy);
    const moved = y !== this.lastY || pointerMoved;
    if (moved) this.lastInput = frame.now;
    this.lastCx = ptr.cx;
    this.lastCy = ptr.cy;

    if (this.still) {
      if (this.drawn && !moved && !this.dirty) return false;
    } else if (this.drawn && !moved && frame.now - this.lastInput > IDLE_MS && this.q.idleFps > 0) {
      // En reposo, el movimiento ambiente baja de cuadros por segundo: la deriva es lenta (menos de 8 px/s) y no
      // se nota. Tras 10 s sin tocar nada baja a la mitad.
      const fps = frame.now - this.lastInput > DEEP_IDLE_MS ? this.q.idleFps / 2 : this.q.idleFps;
      if (frame.now - this.lastDraw < 1000 / fps - 2) return true;
    }

    const t0 = performance.now();
    if (this.born === 0) this.born = frame.now;
    this.intro = this.still ? 1 : clamp((frame.now - this.born) / (INTRO_S * 1000));
    const steps = this.still ? 0 : clamp((frame.now - this.lastDraw) / 16.667, 0.5, 2);
    const dy = this.still ? 0 : clamp(y - this.lastY, -60, 60);
    this.lastS = this.stateAt(y, vh);
    this.render(this.lastS, this.still ? 0 : frame.time, steps, dy, y);
    this.lastDraw = frame.now;
    this.lastY = y;
    this.dirty = false;
    this.drawn = true;
    this.snapAll = false;
    this.snapLo = this.snapHi = 0;
    this.frames++;
    if (!this.still) this.regulate(performance.now() - t0, frame.chained);
    return !this.still || this.intro < 1;
  };

  /** Estado continuo 0 … zonas − 1: cada zona toma su forma mientras su borde superior recorre su tramo de pantalla. */
  private stateAt(y: number, vh: number): number {
    const zs = this.ordered;
    let s = 0;
    for (let i = 1; i < zs.length; i++) {
      const r = zs[i]!.ramp ?? RAMP;
      s += sm(clamp((vh * r.start - (zs[i]!.box.top - y)) / (vh * r.span)));
    }
    return Math.min(zs.length - 1, s);
  }

  /** Regulador: si el campo se pasa de su presupuesto de CPU de forma sostenida, dibuja menos; si sobra, recupera. */
  private regulate(ms: number, chained: boolean): void {
    if (!chained) return;
    this.cost += (ms - this.cost) * 0.1;
    const budget = this.q.budgetMs;
    if (this.cost > budget) {
      this.under = 0;
      if (++this.over >= GOV_DOWN && this.gov > GOV_MIN) {
        this.gov = Math.max(GOV_MIN, this.gov * 0.78);
        this.over = 0;
        this.cost = budget * 0.8;
        this.syncActive();
      }
    } else if (this.cost < budget * 0.55) {
      this.over = 0;
      if (++this.under >= GOV_UP && this.gov < 1) {
        const before = this.gov;
        this.gov = Math.min(1, this.gov * 1.18);
        this.under = 0;
        this.syncActive();
        // Las que vuelven a dibujarse estaban congeladas: se ubican en su objetivo en vez de cruzar la pantalla.
        this.snapLo = before;
        this.snapHi = this.gov;
      }
    } else {
      this.over = 0;
      this.under = 0;
    }
  }

  // ── Dibujo ────────────────────────────────────────────────────────────────────────────────────────────────

  private render(s: number, time: number, steps: number, dy: number, scrollY: number): void {
    const { ctx, v, still } = this;
    const W = v.W;
    const H = v.H;
    const dark = this.dark;
    const additive = dark && this.q.additive;
    const pal = dark ? PALETTE.dark : PALETTE.light;
    const last = this.seq.length - 1;
    const i0 = Math.floor(s);
    const i1 = Math.min(last, i0 + 1);
    const f = sm(s - i0);
    const d0 = this.seq[i0]!;
    const d1 = this.seq[i1]!;
    const p0 = this.seqParams[i0]!;
    const p1 = this.seqParams[i1]!;
    const base = (d0.alpha + (d1.alpha - d0.alpha) * f) * (dark ? (additive ? 1 : 1.12) : 1.2) * this.intro;
    const grow = dark ? 1 : 1.18;
    const quietK = d0.quiet + (d1.quiet - d0.quiet) * f;
    const mobile = v.mobile;
    const mix = f > 0.0005;
    // En las formas con `sides` (versus) el color sale del lado de la partícula; cambia de estilo solo al cruzar de bloque.
    const bySide = ((d0.sides ? 1 - f : 0) + (d1.sides ? f : 0)) > 0.5;
    const ptr = scroll.pointer;
    const mouseOn = this.q.pointer && !still && ptr.on;
    const mx = mouseOn ? ptr.cx : W / 2;
    const my = mouseOn ? ptr.cy : H / 2;
    const gov = this.gov;
    const T = this.thr;
    const snapLo = this.snapLo;
    const snapHi = this.snapHi;
    // Forma con efectos propios (la cabeza): su peso en este cuadro, de 0 (fuera) a 1 (toda la pantalla).
    const fxd = d0.fx ?? d1.fx;
    const hw = fxd ? (d0.fx ? 1 - f : 0) + (d1.fx ? f : 0) : 0;
    const kSpring = (0.012 + (fxd ? fxd.spring : 0) * hw) * steps;
    const pushK = 1 - (fxd ? fxd.push : 0) * hw;
    const fxPal = fxd?.palette;
    const par = 1 - hw;
    const damp = Math.pow(0.86, steps);
    const pageK = 1 - s;
    const X = this.x;
    const Y = this.y;
    const VX = this.vx;
    const VY = this.vy;
    const Z = this.z;
    const SZ = this.size;
    const PH = this.ph;
    const PG = this.page;
    const out = this.out;
    const out2 = this.out2;
    const near = this.near;
    const st = this.st;
    let nearN = 0;

    ctx.clearRect(0, 0, W, H);
    // El canvas es fijo y el <main> pinta encima del footer (sin migrar): no se dibuja por debajo del <main>.
    const clipB = this.main.box.top + this.main.box.height - scrollY;
    const clipped = clipB < H;
    if (clipped) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, W, Math.max(0, clipB));
      ctx.clip();
    }
    ctx.globalCompositeOperation = additive ? 'lighter' : 'source-over';
    if (fxd && hw > 0.0005) {
      const env = this.env;
      env.W = W;
      env.H = H;
      env.dark = dark;
      env.additive = additive;
      env.pal = pal;
      env.grow = grow;
      env.mouseOn = mouseOn;
      env.px = ptr.cx;
      env.py = ptr.cy;
      env.font = this.font;
      fxd.begin(hw, time, steps, env);
      if (hw > 0.3) fxd.glow(ctx, hw);
    }

    for (let g = 0; g < 4; g++) {
      const from = this.start[g]!;
      const to = from + this.len[g]!;
      // Color de la paleta vigente: el del grupo, el del lado (versus) o el del rasgo (cabeza).
      let cur = bySide ? 0 : g;
      ctx.fillStyle = pal[cur]!;
      ctx.strokeStyle = pal[cur]!;
      for (let i = from; i < to; i++) {
        const th = T[i]!;
        if (th >= gov) continue;
        const z = Z[i]!;
        const ph = PH[i]!;
        d0.at(p0, i, Z, PH, time, v, out);
        let tx = out[0]!;
        let ty = out[1]!;
        if (mix) {
          d1.at(p1, i, Z, PH, time, v, out2);
          tx += (out2[0]! - tx) * f;
          ty += (out2[1]! - ty) * f;
        }
        let px: number;
        let py: number;
        if (still || this.snapAll || (th >= snapLo && th < snapHi)) {
          px = tx;
          py = ty;
          VX[i] = 0;
          VY[i] = 0;
        } else {
          px = X[i]!;
          py = Y[i]!;
          let vx = (VX[i]! + (tx - px) * kSpring) * damp;
          let vy = (VY[i]! + (ty - py) * kSpring) * damp;
          if (mouseOn) {
            const ddx = px - ptr.cx;
            const ddy = py - ptr.cy;
            const d2 = ddx * ddx + ddy * ddy;
            if (d2 < PUSH_R * PUSH_R && d2 > 1) {
              const d = Math.sqrt(d2);
              const push = (1 - d / PUSH_R) * 1.7 * z * steps * pushK;
              vx += (ddx / d) * push;
              vy += (ddy / d) * push;
            }
          }
          VX[i] = vx;
          VY[i] = vy;
          px += vx * steps;
          py += vy * steps - dy * (z - 0.45) * 0.16 * par;
        }
        X[i] = px;
        Y[i] = py;

        // Profundidad: las más cercanas se desplazan un poco con el mouse (menos mientras hay una cabeza).
        const ox = px + (mx - W / 2) * (z - 0.8) * 0.05 * par;
        const oy = py + (my - H / 2) * (z - 0.8) * 0.05 * par;
        const quiet = mobile ? 0.42 : ox < W * 0.47 ? quietK + (1 - quietK) * clamp((ox - W * 0.38) / (W * 0.09)) : 1;
        let a = (0.26 + z * 0.52) * quiet * base;
        let sz = SZ[i]!;
        let want = bySide ? (i >> SIDE_BLOCK_BITS) & 1 : g;
        let strokeAng = NaN;
        let strokeLen = 0;
        if (fxd && hw > 0.0005) {
          fxd.style(i, time, PH, Z, st);
          a = a * st[0]! + st[5]!;
          sz = sz * st[1]! + st[6]!;
          if (st[2]! >= 0) want = st[2]!;
          strokeAng = st[3]!;
          strokeLen = st[4]!;
        }
        if (want !== cur) {
          cur = want;
          const col = want >= 10 ? fxPal![want - 10]! : pal[want]!;
          ctx.fillStyle = col;
          ctx.strokeStyle = col;
        }
        ctx.globalAlpha = a > 1 ? 1 : a < 0 ? 0 : a;
        if (PG[i] === 1 && pageK > 0) {
          // Hojas de CV sueltas: se desvanecen a medida que el campo se ordena.
          const w = 18 * z * pageK + 2;
          const h = 24 * z * pageK + 2;
          ctx.save();
          ctx.translate(ox, oy);
          ctx.rotate(Math.sin(time * 0.3 + ph) * 0.35 * pageK);
          ctx.lineWidth = 1.2;
          ctx.strokeRect(-w / 2, -h / 2, w, h);
          for (let l = 0; l < 3; l++) ctx.fillRect(-w * 0.3, -h * 0.22 + l * h * 0.2, w * (l === 2 ? 0.35 : 0.6), 1.2);
          ctx.restore();
        } else if (strokeAng === strokeAng) {
          // Mechones y cejas de la cabeza: trazo corto en la dirección del pelo (gira con la cabeza).
          ctx.lineWidth = (1.1 + z * 0.7) * grow;
          ctx.lineCap = 'round';
          const cx = Math.cos(strokeAng) * strokeLen;
          const cy = Math.sin(strokeAng) * strokeLen;
          ctx.beginPath();
          ctx.moveTo(ox - cx, oy - cy);
          ctx.lineTo(ox + cx, oy + cy);
          ctx.stroke();
        } else if (sz < 2.1) {
          ctx.fillRect(ox, oy, sz * grow, sz * grow);
        } else {
          ctx.beginPath();
          ctx.arc(ox, oy, sz * 0.62 * grow, 0, 6.2832);
          ctx.fill();
        }
        if (mouseOn && nearN < NEAR_MAX) {
          const nx = ox - ptr.cx;
          const ny = oy - ptr.cy;
          if (nx * nx + ny * ny < REACH2) {
            near[nearN * 2] = ox;
            near[nearN * 2 + 1] = oy;
            nearN++;
          }
        }
      }
    }
    ctx.lineCap = 'butt';

    if (nearN > 0) {
      ctx.strokeStyle = pal[0];
      ctx.lineWidth = 1;
      for (let k = 0; k < nearN; k++) {
        const qx = near[k * 2]!;
        const qy = near[k * 2 + 1]!;
        ctx.globalAlpha = Math.max(0, 0.45 * (1 - Math.hypot(qx - ptr.cx, qy - ptr.cy) / 150)) * this.intro;
        ctx.beginPath();
        ctx.moveTo(ptr.cx, ptr.cy);
        ctx.lineTo(qx, qy);
        ctx.stroke();
      }
    }
    if (fxd && hw > 0.5) fxd.overlay(ctx, hw, time, steps);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (clipped) ctx.restore();
  }

  // ── Ciclo de vida y QA ────────────────────────────────────────────────────────────────────────────────────

  /** Métricas para `__veebot.info().field`. */
  readonly info = (): Record<string, unknown> => ({
    tier: this.tier,
    still: this.still,
    size: [this.v.W, this.v.H],
    dpr: this.dpr,
    particles: this.n,
    drawn: this.drawnN,
    quality: Number(this.gov.toFixed(2)),
    costMs: Number(this.cost.toFixed(2)),
    frames: this.frames,
    zones: this.ordered.map((z) => z.state),
    s: Number(this.lastS.toFixed(3)),
    visible: this.drawn,
  });

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    clearTimeout(this.rebuildTimer);
    this.offTask();
    this.ro.disconnect();
    this.mo.disconnect();
    this.main.untrack();
    // Las formas con chunk propio quedan cargadas, pero sueltan lo que dejaron en el documento.
    for (const d of Object.values(STATES)) {
      if (!d.fx) continue;
      d.setupN = undefined;
      d.fx.dispose?.();
    }
    setDebugSection('field', null);
    delete document.documentElement.dataset.field;
  }
}
