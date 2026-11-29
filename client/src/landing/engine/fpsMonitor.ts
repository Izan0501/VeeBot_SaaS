// Monitor de FPS con histéresis (reemplaza PerformanceMonitor/AdaptiveDpr). Es puro, sin three ni DOM, para
// poder verificarlo con intervalos sintéticos.
//
// - Solo recibe cuadros consecutivos (FrameDriver los marca con `chained`): el render bajo demanda deja huecos
//   de reposo que no son lentitud. Un cuadro lento cuenta siempre, por lento que sea; más de 1 s es una pausa
//   (pestaña oculta, depurador) y se descarta.
// - Bajar exige 2 ventanas malas seguidas (< 45 fps) y subir, 4 buenas (> 57 fps). Entre 45 y 57 no cambia nada.
// - Después de cada cambio se descarta una ventana, porque incluye el costo del cambio.
// - Si la calidad oscila 3 veces (baja, sube, baja…), deja de subir y se queda en el último nivel estable.

export const FPS_WINDOW = 60;
export const FPS_LOW = 45;
export const FPS_HIGH = 57;
const LOW_WINDOWS = 2;
const HIGH_WINDOWS = 4;
const MAX_INTERVAL_MS = 1000;
const MAX_FLIPS = 3;

export type Step = -1 | 0 | 1;

export class FpsMonitor {
  /** FPS de la última ventana completa. */
  fps = 0;
  private count = 0;
  private sum = 0;
  private low = 0;
  private high = 0;
  private skip = 0;
  private lastApplied: Step = 0;
  private flips = 0;

  /** Una muestra por cuadro dibujado y consecutivo: su intervalo en ms. Devuelve -1 (bajar), 1 (subir) o 0. */
  sample(interval: number): Step {
    if (!(interval > 0 && interval <= MAX_INTERVAL_MS)) return 0;
    this.sum += interval;
    if (++this.count < FPS_WINDOW) return 0;
    this.fps = Math.round((1000 * this.count) / this.sum);
    this.count = this.sum = 0;
    if (this.skip > 0) {
      this.skip--;
      return 0;
    }
    if (this.fps < FPS_LOW) {
      this.low++;
      this.high = 0;
    } else if (this.fps > FPS_HIGH) {
      this.high++;
      this.low = 0;
    } else {
      this.low = this.high = 0;
    }
    if (this.low >= LOW_WINDOWS) return this.step(-1);
    if (this.high >= HIGH_WINDOWS) return this.flips < MAX_FLIPS ? this.step(1) : ((this.high = 0), 0);
    return 0;
  }

  /** El motor avisa que aplicó el cambio (en el piso o en el tope no hay nada que aplicar y no cuenta). */
  applied(step: -1 | 1): void {
    if (this.lastApplied !== 0 && this.lastApplied !== step) this.flips++;
    this.lastApplied = step;
    this.skip = 1;
  }

  private step(step: -1 | 1): Step {
    this.low = this.high = 0;
    return step;
  }
}
