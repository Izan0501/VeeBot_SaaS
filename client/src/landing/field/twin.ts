// Estado compartido entre la escena del Digital Twin (DOM: CV, chat, guion de la entrevista) y la cabeza de
// partículas del fondo (`shapes/head`). Lo escribe la escena una vez por cuadro; la cabeza solo lo lee. Es un objeto
// mutable, fuera de React: nada de esto pasa por `setState`.

export interface TwinTag {
  /** Texto de la etiqueta del CV que orbita la cabeza. */
  t: string;
  /** Palabras (en minúscula) que, si aparecen en la respuesta, la encienden. */
  k: string[];
  on: boolean;
}

export interface TwinState {
  /** Candidato mostrado: 0 María, 1 Carlos. */
  cand: number;
  /** 1 mientras el gemelo escribe una respuesta: la cabeza mueve la boca. */
  speak: number;
  /** 1 mientras "piensa" (la pregunta ya está y la respuesta todavía no): mira hacia arriba. */
  think: number;
  /** 1 mientras escribe con un pasaje del CV de respaldo: hilo de puntos desde el pasaje hasta la frente. */
  beam: number;
  /** Dónde está el pasaje que respalda la respuesta (borde derecho y centro, en px del viewport). */
  pass: { x: number; y: number; h: number } | null;
  /** Caja del hueco de la cabeza en el viewport (px). */
  head: { x: number; y: number; w: number; h: number } | null;
  tags: TwinTag[];
  /** Etiqueta (ya traducida) de lo que el CV no dice; vacía si no hay. */
  ghost: string;
}

export const twin: TwinState = { cand: 1, speak: 0, think: 0, beam: 0, pass: null, head: null, tags: [], ghost: '' };

/** Al salir de la landing: el próximo montaje arranca con Carlos y sin nada encendido. */
export function resetTwin(): void {
  twin.cand = 1;
  twin.speak = twin.think = twin.beam = 0;
  twin.pass = null;
  twin.head = null;
  twin.tags = [];
  twin.ghost = '';
}
