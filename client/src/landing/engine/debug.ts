// Herramientas de QA. `window.__veebot` existe en desarrollo o con `?debug=1` (para medir en hardware real
// sobre un build de producción). `?tier=` y `?poster=1` funcionan siempre.

export interface DebugState {
  /** Tiempo congelado de las líneas de tiempo (segundos), o null. */
  freeze: number | null;
  /** Progreso forzado por etapa (0–1). */
  progress: Record<string, number | undefined>;
}

export const debugState: DebugState = { freeze: null, progress: {} };

type InfoProvider = () => Record<string, unknown>;
let info: InfoProvider = () => ({});

/** SceneRoot registra de dónde salen las métricas del renderer. */
export function setDebugInfo(provider: InfoProvider): void {
  info = provider;
}

export const debugEnabled = (): boolean => import.meta.env.DEV || new URLSearchParams(location.search).get('debug') === '1';

export function installDebug(onChange: () => void): void {
  if (!debugEnabled()) return;
  const api = {
    freeze(t: number | null) {
      debugState.freeze = t;
      onChange();
    },
    setProgress(stage: string, p: number | null) {
      debugState.progress[stage] = p ?? undefined;
      onChange();
    },
    info: () => info(),
  };
  (window as unknown as { __veebot: typeof api }).__veebot = api;
}
