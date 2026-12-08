// Espera a que la página termine de cargar y el hilo esté ocioso. Sin dependencias: lo usan el arranque del motor
// y las secciones que piden su chunk diferido, y este archivo va en el chunk inicial.

/**
 * Corre `fn` cuando la página terminó de cargar y el hilo principal está ocioso. La primera creación de un
 * contexto WebGL es síncrona y cara (arranca el proceso de GPU: 1.45 s con SwiftShader y CPU 4×); hacerla
 * durante el render inicial bloqueaba la interacción. Devuelve la función que la cancela.
 */
export function afterLoadIdle(fn: () => void): () => void {
  let cancel = () => {};
  const idle = () => {
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(fn, { timeout: 2500 });
      cancel = () => window.cancelIdleCallback(id);
    } else {
      const id = window.setTimeout(fn, 200);
      cancel = () => window.clearTimeout(id);
    }
  };
  if (document.readyState === 'complete') idle();
  else {
    window.addEventListener('load', idle, { once: true });
    cancel = () => window.removeEventListener('load', idle);
  }
  return () => cancel();
}
