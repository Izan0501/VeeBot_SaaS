// Contrato entre DashMac (que mide y registra sus elementos al montar, al cargar las fuentes y al cambiar de
// idioma) y el controlador 3D (que solo escribe en cada cuadro): el loop nunca mide ni busca en el DOM.

/** Tramo fijo de la Mac, en pantallas de scroll: el recorrido del prototipo y, después, el cierre de la tapa. */
export const MAC_TRAVEL = { tour: 3.4, close: 0.9 } as const;
/** Alto del contenedor fijo, en pantallas: la que ocupa la etapa más lo que se recorre. */
export const MAC_PIN_VH = 1 + MAC_TRAVEL.tour + MAC_TRAVEL.close;
/** Progreso del tramo en el que termina el recorrido y empieza el cierre. */
export const MAC_TOUR_END = MAC_TRAVEL.tour / (MAC_TRAVEL.tour + MAC_TRAVEL.close);

export type MacScreen = 'candidates' | 'analytics' | 'twin' | 'compare';
export const MAC_SCREENS: readonly MacScreen[] = ['candidates', 'analytics', 'twin', 'compare'];

export interface MacDom {
  root: HTMLElement;
  /** Cada pantalla: su capa y el contenido que se desplaza adentro. */
  screens: Record<MacScreen, { layer: HTMLElement; body: HTMLElement }>;
  /** Mensajes del gemelo, en orden; las respuestas traen sus palabras. */
  chat: { el: HTMLElement; words: HTMLElement[]; end: number }[];
  /** Alto disponible para la conversación; `end` es dónde termina cada mensaje dentro de ese alto. */
  chatRoom: number;
  /** Resultados del comparador: ganadora, otra y veredicto. */
  results: HTMLElement[];
}

export const macMetrics: {
  /** Cuánto desborda cada pantalla, en px del dashboard. */
  scroll: Record<MacScreen, number>;
  /** Sube con cada medición: el controlador vuelve a escribir la pantalla. */
  version: number;
  dom: MacDom | null;
} = {
  scroll: { candidates: 0, analytics: 0, twin: 0, compare: 0 },
  version: 0,
  dom: null,
};
