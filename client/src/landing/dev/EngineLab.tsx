// Banco de pruebas del motor (solo desarrollo, ruta /__engine). No forma parte de la landing:
// valida el canvas único, el apilado, el loop bajo demanda, los tiers y la paridad con el prototipo.
// Parámetros: ?tier=low|mid|high · ?poster=1 · ?noscreen=1 (oculta las pantallas para comparar cuerpos).

import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import '../engine/engine.css';
import { installDebug } from '../engine/debug';
import { requestRender, startDriver, stopDriver, wake } from '../engine/FrameDriver';
import { QUALITY, applyTier, clearTier, detectTier, type QualityConfig } from '../engine/quality';
import { registerStage } from '../engine/stageSlots';
import { probeWebGL, releaseProbe, setNo3d } from '../engine/webgl';

const LabScene = lazy(() => import('./LabScene'));
const params = new URLSearchParams(location.search);
const noScreen = params.get('noscreen') === '1';

interface StageProps {
  id: string;
  fov: number;
  screen: { name: string; w: number; h: number; kind: 'phone' | 'mac' };
  pinned?: { vh: number; poster: number };
  /** Caja de la etapa (por defecto, todo el contenedor). Replica las del prototipo para comparar. */
  box?: CSSProperties;
}

function LabStage({ id, fov, screen, pinned, box }: StageProps) {
  const el = useRef<HTMLDivElement>(null);
  const dom = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const sticky = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!el.current || !dom.current) return;
    return registerStage({ id, el: el.current, dom: dom.current, pin: pin.current ?? undefined, sticky: sticky.current ?? undefined, fov, posterProgress: pinned?.poster });
  }, [id, fov, pinned?.poster]);

  const stage = (
    <div className="st" ref={el} style={box ?? { height: '100%' }}>
      <div className="st-dom" ref={dom}>
        <div className={`pl pl-screen ${screen.kind === 'phone' ? 'pl-phone' : 'pl-mac'}`} data-pl={screen.name} style={noScreen ? { opacity: 0 } : undefined} role="img" aria-label={`Pantalla de prueba ${id}`}>
          <PlaceholderScreen kind={screen.kind} />
          {screen.kind === 'phone' ? <div className="island" /> : <><div className="notch" /><div className="mac-off" /></>}
          <div className="pl-glare" />
        </div>
      </div>
    </div>
  );
  if (!pinned) return stage;
  return (
    <div ref={pin} style={{ height: `calc(var(--vh) * ${pinned.vh}px)` }}>
      <div ref={sticky} className="st-sticky" style={{ overflow: 'hidden' }}>{stage}</div>
    </div>
  );
}

function PlaceholderScreen({ kind }: { kind: 'phone' | 'mac' }) {
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#F4F7F6', color: '#0B2530', padding: kind === 'phone' ? '72px 24px' : '56px 48px', font: '500 16px/1.5 system-ui' }}>
      <p style={{ font: '800 28px/1.1 system-ui', letterSpacing: '-.02em', margin: 0 }}>Pantalla de prueba</p>
      <p style={{ color: '#587079', margin: '12px 0 24px' }}>El showcase real del dashboard llega en M1. Este texto es DOM proyectado: se puede seleccionar.</p>
      <div style={{ display: 'grid', gap: 12 }}>
        {[98, 91, 84].map((s) => (
          <div key={s} style={{ background: '#fff', border: '1px solid #D6E0DE', borderRadius: 16, padding: 16 }}>
            <b>{s}% Match</b>
            <div style={{ height: 10, borderRadius: 5, background: '#EDF2F1', marginTop: 8 }}><div style={{ width: `${s}%`, height: '100%', borderRadius: 5, background: '#0B7A75' }} /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Hud() {
  const [info, setInfo] = useState<Record<string, unknown>>({});
  useEffect(() => {
    // 2 veces por segundo, solo en el banco de pruebas: no es parte del loop.
    const id = window.setInterval(() => {
      const api = (window as unknown as { __veebot?: { info: () => Record<string, unknown> } }).__veebot;
      if (api) setInfo(api.info());
    }, 500);
    return () => window.clearInterval(id);
  }, []);
  const { stages, ...rest } = info;
  return (
    <pre style={hud}>
      {JSON.stringify(rest, null, 1)}
      {'\n'}
      {JSON.stringify(stages)}
    </pre>
  );
}

const hud: CSSProperties = { position: 'fixed', left: 12, bottom: 12, zIndex: 50, margin: 0, padding: 10, maxWidth: 360, background: 'rgba(7,24,31,.86)', color: '#bfe8df', font: '11px/1.35 ui-monospace,monospace', borderRadius: 10, whiteSpace: 'pre-wrap' };

function Section({ bg, children, label }: { bg: string; children: ReactNode; label: string }) {
  return (
    <section style={{ position: 'relative', background: bg, padding: '72px 24px', color: '#0B2530' }}>
      <p style={{ font: '700 12px system-ui', letterSpacing: '.12em', textTransform: 'uppercase', margin: '0 0 16px', color: '#587079' }}>{label}</p>
      {children}
    </section>
  );
}

export default function EngineLab() {
  const [quality, setQuality] = useState<QualityConfig | null>(null);
  const [no3d, setNo3dState] = useState(false);

  useEffect(() => {
    // La detección es asíncrona: si la ruta se desmonta antes, solo se libera la sonda.
    let alive = true;
    startDriver({ smooth: true });
    installDebug(() => {
      requestRender();
      wake(4);
    });
    const probe = probeWebGL();
    if (!probe) {
      setNo3d(true);
      setNo3dState(true);
    } else {
      void detectTier(probe).then(({ tier }) => {
        releaseProbe(probe);
        if (!alive) return;
        applyTier(tier);
        setQuality(QUALITY[tier]);
      });
    }
    return () => {
      alive = false;
      stopDriver();
      setNo3d(false);
      clearTier();
    };
  }, []);

  const onContextFail = useCallback(() => {
    setNo3d(true);
    setNo3dState(true);
  }, []);

  return (
    <div style={{ background: '#F4F7F6', minHeight: '100vh' }}>
      {/* Mismo contexto de apilado que LandingLayout: el canvas vive dentro del <main> aislado. */}
      <main style={{ position: 'relative', zIndex: 0, isolation: 'isolate' }}>
        {quality && !no3d && (
          <Suspense fallback={null}>
            <LabScene quality={quality} onContextFail={onContextFail} />
          </Suspense>
        )}
        <Section bg="#F4F7F6" label="Hero · iPhone titanio natural (pose t = 13 con ?poster=1)">
          {/* Misma grilla que .hero-grid del prototipo: columnas de 584 px en 1440. */}
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 64, alignItems: 'center', maxWidth: 1232, margin: '0 auto' }}>
            <div>
              <h1 style={{ font: '800 64px/1 system-ui', letterSpacing: '-.03em', margin: 0 }}>Banco de pruebas del motor</h1>
              <p style={{ fontSize: 18, color: '#3C5661' }}>Una sola etapa 3D por sección, un único canvas fijo. La tarjeta de la derecha tiene <code>position: relative</code> y <code>transform</code>: debe quedar por debajo del modelo, como en el prototipo.</p>
            </div>
            <div style={{ position: 'relative' }}>
              <div style={{ position: 'absolute', left: -40, top: 120, width: 220, padding: 16, borderRadius: 16, background: '#fff', border: '1px solid #D6E0DE', transform: 'rotate(-4deg)', zIndex: 'auto' }}>Tarjeta con transform (prueba de apilado)</div>
              <LabStage id="hero" fov={24} screen={{ name: 'hero-screen', w: 390, h: 844, kind: 'phone' }} box={{ height: 'min(calc(var(--vh) * .86px), 820px)', minHeight: 560 }} />
            </div>
          </div>
        </Section>
        <Section bg="#FFFFFF" label="Métricas · MacBook pinned (4.4 vh)">
          <LabStage id="mac" fov={22} screen={{ name: 'mac-screen', w: 1440, h: 944, kind: 'mac' }} pinned={{ vh: 4.4, poster: 0.55 }} />
        </Section>
        <Section bg="#F4F7F6" label="Comparador · iPhone titanio azul pinned (4 vh)">
          {/* Columna central de .cmp-st del prototipo: 460 px, con 72 px arriba y 96 abajo. Prueba también
              que el rectángulo de una etapa desplazada dentro del sticky salga bien sin leer layout. */}
          <LabStage id="cmp" fov={24} screen={{ name: 'cmp-screen', w: 390, h: 844, kind: 'phone' }} pinned={{ vh: 4, poster: 0.8 }} box={{ width: 460, height: 'calc(var(--vh) * 1px - 168px)', margin: '72px auto 0' }} />
        </Section>
        <Section bg="#07181F" label="Fin">
          <p style={{ color: '#EAF3F2', height: 400 }}>Fin del recorrido.</p>
        </Section>
      </main>
      <Hud />
    </div>
  );
}
