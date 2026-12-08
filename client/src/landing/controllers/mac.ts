// Controlador 3D de Métricas (prototipo: `initMac` de engine3d.js). A lo largo del tramo fijo, la MacBook abre la
// tapa, la cámara queda de frente a la pantalla y el dashboard recorre Candidatos → Analíticas → Digital Twin →
// Comparador (el guion de la pantalla está en `macScreen`). Al final (fuera del prototipo) la tapa se cierra y la cámara vuelve a la
// pose inicial; como todo depende del progreso, al subir desde abajo se reabre mostrando el Comparador.

import type { ControllerFactory } from '../engine/Stage';
import { clamp, fitDistance, lerp, rad, seg, sm } from '../engine/math';
import { scroll } from '../engine/scrollStore';
import { MAC_TOUR_END, macMetrics, type MacDom } from '../screens/macMetrics';
import { MAC } from '../three/mac';
import { writeMacScreen } from './macScreen';

export const macController: ControllerFactory = (stage, assets) => {
  const m = assets.mac();
  stage.scene.add(m.group);
  const screen = stage.addScreen('mac-screen', m.screen, MAC.screenW, MAC.screenCss.w, MAC.screenCss.h);
  // Las píldoras de pasos son parte de la etapa: se buscan una vez, al crear el controlador.
  const pills = [...stage.slot.dom.querySelectorAll<HTMLElement>('[data-mac-step]')];
  // Las variables van en el elemento que las usa: en la pantalla entera, cada cambio recalcula todo el dashboard.
  const dark = screen?.el.querySelector<HTMLElement>('.mac-off');
  const glare = screen?.el.querySelector<HTMLElement>('.pl-glare');

  let last = -1;
  let lastAspect = 0;
  let lastVersion = -1;
  let lastDom: MacDom | null = null;
  let lastStep = -1;
  /** Pose del último render pedido: apertura, cámara y encuadre. */
  let lastPose = '';

  return {
    update() {
      const p = stage.progress;
      const cam = stage.camera;
      const dom = macMetrics.dom;
      if (p === last && cam.aspect === lastAspect && macMetrics.version === lastVersion && dom === lastDom) return false;
      last = p;
      lastAspect = cam.aspect;
      lastVersion = macMetrics.version;
      lastDom = dom;

      // `t` es el recorrido del prototipo (0 a 1) y `shut` el cierre que le sigue.
      const t = clamp(p / MAC_TOUR_END);
      const shut = seg(p, MAC_TOUR_END, 1);

      // Tapa y cámara (apertura con los valores literales del prototipo; el cierre la recorre al revés).
      const ope = sm(seg(t, 0.03, 0.25)) * (1 - sm(seg(shut, 0.08, 0.85)));
      m.lid.rotation.x = Math.PI / 2 - rad(113) * ope;
      m.lid.position.y = lerp(0.45, 0.22, ope);
      const k = sm(seg(t, 0, 0.27)) * (1 - sm(seg(shut, 0.08, 0.95)));
      m.group.rotation.y = lerp(rad(-30), 0, k);
      m.group.rotation.x = lerp(rad(4), rad(23), k);
      // Al final la cámara queda de frente a la pantalla: el texto se lee sin deformación.
      const dEnd = fitDistance(cam.fov, cam.aspect, 32.8, 31.6, 1);
      const dStart = fitDistance(cam.fov, cam.aspect, 52, 40, 1.04);
      const lookZ = -9.84;
      const cyEnd = cam.aspect < 1 ? 15.4 : 12.6;
      cam.position.set(0, lerp(dStart * 0.6, cyEnd, k), lerp(dStart * 0.8, lookZ + dEnd, k));
      cam.lookAt(0, lerp(0, cyEnd, k), lerp(0, lookZ, k));

      if (screen) {
        screen.hidden = ope < 0.06;
        // Al cerrarse, la pantalla se apaga recién con la tapa bastante baja.
        const off = Math.max(1 - sm(seg(t, 0.17, 0.3)), sm(seg(shut, 0.4, 0.75)));
        dark?.style.setProperty('--off', off.toFixed(3));
        glare?.style.setProperty('--gl', (0.04 + (1 - k) * 0.2).toFixed(3));
      }

      // Pantalla del dashboard (guion en `macScreen`) y píldora de la pantalla activa.
      const cur = dom ? writeMacScreen(dom, t, scroll.reducedMotion) : 0;
      if (cur !== lastStep) {
        lastStep = cur;
        pills.forEach((el, j) => (el.dataset.on = String(j === cur)));
      }
      // Solo se dibuja en 3D si cambió la pose. En el recorrido de las pantallas la Mac está quieta: ahí cambia
      // el DOM y el canvas conserva su último cuadro.
      const pose = `${ope.toFixed(5)}|${k.toFixed(5)}|${cam.aspect}`;
      if (pose === lastPose) return false;
      lastPose = pose;
      return true;
    },
    dispose() {
      // Sin motor (contexto perdido) la pantalla queda plana y encendida.
      dark?.style.removeProperty('--off');
      glare?.style.removeProperty('--gl');
    },
  };
};
