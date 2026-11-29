// Controladores de prueba del banco /__engine: reproducen las poses del prototipo (initHero sin la ingesta,
// initMac, initCmp) para validar el motor, el apilado y la paridad visual. Las versiones de producción
// llegan con M1 (hero), M3 (Mac) y M4 (comparador).

import { MAC } from '../three/mac';
import { PHONE } from '../three/phone';
import type { ControllerFactory } from '../engine/Stage';
import { clamp, eo, fitDistance, lerp, rad, seg, sm } from '../engine/math';
import { scroll } from '../engine/scrollStore';

export const heroLab: ControllerFactory = (stage, assets) => {
  const ph = assets.phone('natural');
  stage.scene.add(ph.group);
  stage.addScreen('hero-screen', ph.screen, PHONE.screenW, PHONE.screenCss.w, PHONE.screenCss.h);
  const t0 = performance.now();
  let px = 0;
  let py = 0;
  let lastSig = '';
  const still = (): boolean => scroll.reducedMotion || scroll.poster;
  return {
    continuous: () => !still() && stage.effects.idle,
    update() {
      const cam = stage.camera;
      cam.position.set(0, 0, fitDistance(cam.fov, cam.aspect, 9.4, 16.2, 1.02));
      cam.lookAt(0, 0, 0);
      const since = (performance.now() - t0) / 1000;
      const intro = still() ? 1 : eo(clamp(since / 1.8));
      const live = !still() && stage.effects.idle;
      const scr = clamp(scroll.y / scroll.vh);
      px += (scroll.pointer.x - px) * 0.05;
      py += (scroll.pointer.y - py) * 0.05;
      const g = ph.group;
      g.rotation.y = lerp(rad(205), rad(-17), intro) + (live ? Math.sin(since * 0.55) * 0.035 + px * 0.1 : 0) + scr * 0.85;
      g.rotation.x = rad(5) + (live ? Math.cos(since * 0.42) * 0.018 - py * 0.06 : 0) - scr * 0.18;
      g.rotation.z = rad(3.5) * intro - scr * 0.12;
      g.position.y = (live ? Math.sin(since * 0.7) * 0.1 : 0) + scr * 1.8;
      g.position.x = lerp(3.5, 0, intro);
      // Solo cambia si la pose o el encuadre cambiaron: así la vista queda limpia y el loop se detiene.
      const sig = `${g.rotation.x.toFixed(5)}|${g.rotation.y.toFixed(5)}|${g.rotation.z.toFixed(5)}|${g.position.x.toFixed(4)}|${g.position.y.toFixed(4)}|${cam.position.z.toFixed(4)}`;
      if (sig === lastSig) return false;
      lastSig = sig;
      return true;
    },
  };
};

export const macLab: ControllerFactory = (stage, assets) => {
  const m = assets.mac();
  stage.scene.add(m.group);
  const screen = stage.addScreen('mac-screen', m.screen, MAC.screenW, MAC.screenCss.w, MAC.screenCss.h);
  let last = -1;
  let lastAspect = 0;
  return {
    update() {
      const p = stage.progress;
      if (p === last && stage.camera.aspect === lastAspect) return false;
      last = p;
      lastAspect = stage.camera.aspect;
      const ope = sm(seg(p, 0.03, 0.25));
      m.lid.rotation.x = Math.PI / 2 - rad(113) * ope;
      m.lid.position.y = lerp(0.45, 0.22, ope);
      const k = sm(seg(p, 0, 0.27));
      m.group.rotation.y = lerp(rad(-30), 0, k);
      m.group.rotation.x = lerp(rad(4), rad(23), k);
      const cam = stage.camera;
      const dEnd = fitDistance(cam.fov, cam.aspect, 32.8, 31.6, 1);
      const dStart = fitDistance(cam.fov, cam.aspect, 52, 40, 1.04);
      const lookZ = -9.84;
      const cyEnd = cam.aspect < 1 ? 15.4 : 12.6;
      cam.position.set(0, lerp(dStart * 0.6, cyEnd, k), lerp(dStart * 0.8, lookZ + dEnd, k));
      cam.lookAt(0, lerp(0, cyEnd, k), lerp(0, lookZ, k));
      if (screen) {
        screen.hidden = ope < 0.06;
        screen.el.style.setProperty('--off', (1 - sm(seg(p, 0.17, 0.3))).toFixed(3));
        screen.el.style.setProperty('--gl', (0.04 + (1 - k) * 0.2).toFixed(3));
      }
      return true;
    },
  };
};

export const cmpLab: ControllerFactory = (stage, assets) => {
  const ph = assets.phone('blue');
  stage.scene.add(ph.group);
  const screen = stage.addScreen('cmp-screen', ph.screen, PHONE.screenW, PHONE.screenCss.w, PHONE.screenCss.h);
  let last = -1;
  let lastAspect = 0;
  return {
    update() {
      const p = stage.progress;
      if (p === last && stage.camera.aspect === lastAspect) return false;
      last = p;
      lastAspect = stage.camera.aspect;
      const cam = stage.camera;
      cam.position.set(0, 0, fitDistance(cam.fov, cam.aspect, 8.6, 15.6, 1.02));
      cam.lookAt(0, 0, 0);
      const enter = sm(seg(p, 0, 0.13));
      const sway = sm(seg(p, 0.13, 1));
      const g = ph.group;
      g.rotation.y = lerp(rad(180 + 34), rad(-24), enter) + lerp(0, rad(50), sway);
      g.rotation.x = lerp(rad(10), rad(-6), sway);
      g.rotation.z = lerp(rad(-8), rad(7), sway);
      screen?.el.style.setProperty('--gl', (0.05 + Math.abs(Math.sin(g.rotation.y)) * 0.28).toFixed(3));
      return true;
    },
  };
};

export const labControllers = { hero: heroLab, mac: macLab, cmp: cmpLab };
