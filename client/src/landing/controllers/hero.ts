// Controlador 3D del hero (prototipo: `initHero` de engine3d.js). iPhone titanio natural con la pantalla de
// ingesta en DOM, entrada girando, balanceo de reposo, paralaje del puntero y pose ligada al scroll. Tres hojas
// de CV vuelan hacia el teléfono al principio de cada vuelta de la ingesta (tier medio y alto).
//
// La pantalla del teléfono no necesita cuadros: su línea de tiempo son eventos con transiciones CSS. El motor
// solo anima de forma continua mientras haya balanceo o mientras las hojas estén en vuelo.

import { Object3D, Vector3 } from 'three';
import type { ControllerFactory } from '../engine/Stage';
import { wake } from '../engine/FrameDriver';
import { clamp, eo, fitDistance, lerp, rad, seg, sm } from '../engine/math';
import { scroll } from '../engine/scrollStore';
import { ingestTimeline } from '../ingest/timeline';
import { PHONE } from '../three/phone';

/** Hoja A4 de 210 × 297 px que mide 5.2 unidades de ancho en la escena. */
const SHEET = { worldW: 5.2, css: { w: 210, h: 297 } };

export const heroController: ControllerFactory = (stage, assets) => {
  const ph = assets.phone('natural');
  stage.scene.add(ph.group);
  const screen = stage.addScreen('hero-screen', ph.screen, PHONE.screenW, PHONE.screenCss.w, PHONE.screenCss.h);

  // Hojas de CV: en el tier bajo no se crean y sus planos quedan ocultos (CSS por defecto de `.pl`).
  const sheets = assets.quality.cvSheets
    ? [0, 1, 2].map((i) => {
        const o = new Object3D();
        stage.scene.add(o);
        return { o, p: stage.addScreen(`cv${i}`, o, SHEET.worldW, SHEET.css.w, SHEET.css.h), opacity: '' };
      })
    : [];

  // El vuelo de las hojas empieza con un evento de la línea de tiempo: si el loop estaba quieto, se despierta.
  const off = sheets.length ? ingestTimeline.subscribe(() => ingestTimeline.sheetsFlying() && wake()) : null;

  const t0 = performance.now();
  const w = new Vector3();
  let px = 0;
  let py = 0;
  let lastSig = '';
  let lastGlare = '';
  const still = (): boolean => scroll.reducedMotion || scroll.poster;

  return {
    continuous: () => (!still() && stage.effects.idle) || ingestTimeline.sheetsFlying(),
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

      let changed = false;
      if (sheets.length) {
        const t = ingestTimeline.now();
        ph.screen.getWorldPosition(w);
        sheets.forEach(({ o, p }, i) => {
          const a = seg(t, 0.9 + i * 0.24, 2.5 + i * 0.18);
          const e = sm(a);
          const vis = a > 0 && a < 1 && !scroll.poster;
          if (p) {
            if (p.hidden === vis) changed = true;
            p.hidden = !vis;
          }
          if (!vis) return;
          changed = true;
          o.position.set(lerp(9 + i * 1.1, w.x, e), lerp(5 - i * 3.2, w.y - 0.6, e), lerp(5 + i * 0.6, w.z + 0.6, e));
          o.rotation.set(lerp(-0.25, 0, e), lerp(-0.7, g.rotation.y, e), lerp(0.32 - i * 0.3, 0, e));
          const k = lerp(1, 0.42, e);
          o.scale.set(k, k, k);
          const opacity = clamp((1 - a) * 6).toFixed(3);
          if (p && sheets[i]!.opacity !== opacity) {
            sheets[i]!.opacity = opacity;
            p.el.style.opacity = opacity;
          }
        });
      }

      // Brillo del vidrio según el giro (prototipo: --gl).
      const glare = (0.05 + Math.abs(Math.sin(g.rotation.y)) * 0.3).toFixed(3);
      if (screen && glare !== lastGlare) {
        lastGlare = glare;
        screen.el.style.setProperty('--gl', glare);
      }

      // Solo hay que redibujar si la pose, el encuadre o las hojas cambiaron: si no, el loop se detiene.
      const sig = `${g.rotation.x.toFixed(5)}|${g.rotation.y.toFixed(5)}|${g.rotation.z.toFixed(5)}|${g.position.x.toFixed(4)}|${g.position.y.toFixed(4)}|${cam.position.z.toFixed(4)}`;
      if (sig !== lastSig) {
        lastSig = sig;
        changed = true;
      }
      return changed;
    },
    dispose: () => off?.(),
  };
};
