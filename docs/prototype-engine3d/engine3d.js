/* VeeBot — motor de la landing.
   Los cuerpos del iPhone y la Mac son geometría WebGL; las pantallas son el dashboard real en DOM,
   proyectado con la misma cámara, así que lo que se ve en el equipo es la interfaz y no una textura. */
(function () {
  'use strict';
  var T;
  var clamp = function (v, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return Math.min(b, Math.max(a, v)); };
  var seg = function (p, a, b) { return clamp((p - a) / (b - a)); };
  var sm = function (t) { return t * t * (3 - 2 * t); };
  var eo = function (t) { return 1 - Math.pow(1 - t, 3); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var rad = function (d) { return d * Math.PI / 180; };
  var reduced = false;
  try { reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  /* ── Geometría ──────────────────────────────────────────────────────── */
  function rr(w, h, r) {
    var s = new T.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
    s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
    s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
    return s;
  }
  function slab(w, h, r, d, bevel, seg2) {
    bevel = bevel || 0;
    var g = new T.ExtrudeGeometry(rr(w - bevel * 2, h - bevel * 2, Math.max(.001, r - bevel)), {
      depth: Math.max(.001, d - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel,
      bevelSegments: seg2 || 5, curveSegments: 28
    });
    g.translate(0, 0, -(d - bevel * 2) / 2);
    return g;
  }
  function M(c, o) { var m = new T.MeshStandardMaterial(Object.assign({ color: c, metalness: 1, roughness: .35 }, o || {})); return m; }
  function P(c, o) { return new T.MeshPhysicalMaterial(Object.assign({ color: c, metalness: 0, roughness: .1, clearcoat: 1, clearcoatRoughness: .08 }, o || {})); }
  function mesh(g, m, x, y, z, parent) { var o = new T.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); if (parent) parent.add(o); return o; }

  function studio(renderer) {
    var s = new T.Scene();
    var room = new T.Mesh(new T.BoxGeometry(40, 24, 40), new T.MeshBasicMaterial({ color: new T.Color(.34, .39, .41), side: T.BackSide }));
    s.add(room);
    var box = function (w, h, x, y, z, i, tint) {
      var c = new T.Color(tint || '#ffffff').multiplyScalar(i);
      var m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: c, side: T.DoubleSide }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
    };
    box(22, 12, 0, 11, 2, 9);
    box(5, 18, -18, 2, 7, 12);
    box(3, 18, 18, 2, 4, 7, '#cfeee8');
    box(26, 4, 0, -2, 19, 2.4);
    box(14, 8, 2, 3, -19, 2.2, '#ffe2cc');
    var pm = new T.PMREMGenerator(renderer);
    var tex = pm.fromScene(s, .025).texture;
    pm.dispose();
    return tex;
  }

  /* iPhone Pro: 70.6 × 146.6 × 8.25 mm (1 unidad = 1 cm) */
  function buildPhone(frameColor, backColor) {
    var g = new T.Group(), W = 7.06, H = 14.66, D = .825, R = 1.14;
    var ti = M(frameColor, { roughness: .3, envMapIntensity: 1.15 });
    mesh(slab(W, H, R, D, .15, 8), ti, 0, 0, 0, g);
    var front = P('#040506', { roughness: .05, envMapIntensity: .9 });
    mesh(slab(W - .14, H - .14, R - .07, .03), front, 0, 0, D / 2 - .003, g);
    var back = P(backColor, { roughness: .52, metalness: .15, clearcoat: .25, clearcoatRoughness: .55, envMapIntensity: .85 });
    mesh(slab(W - .16, H - .16, R - .08, .03), back, 0, 0, -D / 2 + .003, g);

    // Botones y bandas de antena
    var btn = function (x, y, h) { var b = mesh(slab(.11, h, .05, .3, .025, 3), ti, x, y, 0, g); return b; };
    btn(-W / 2 - .018, 4.42, .62); btn(-W / 2 - .018, 3.02, 1.06); btn(-W / 2 - .018, 1.68, 1.06);
    btn(W / 2 + .018, 2.32, 1.72); btn(W / 2 + .018, -2.05, .95);
    var band = new T.MeshStandardMaterial({ color: '#23292c', roughness: .6, metalness: .2 });
    [[-W / 2, 5.95], [W / 2, 5.95], [-W / 2, -5.95], [W / 2, -5.95]].forEach(function (b) {
      var m = mesh(new T.BoxGeometry(.012, .1, D - .26), band, b[0], b[1], 0, g);
      m.position.x += b[0] > 0 ? .002 : -.002;
    });
    mesh(new T.BoxGeometry(1.4, .02, .32), new T.MeshStandardMaterial({ color: '#0a0c0d', roughness: .8 }), 0, -H / 2 - .001, 0, g);

    // Módulo de cámaras
    var cam = new T.Group(); cam.position.set(-1.62, 5.26, -D / 2 - .012); g.add(cam);
    var plate = P(backColor, { roughness: .22, metalness: .2, clearcoat: .7 });
    mesh(slab(3.54, 3.66, .94, .1, .035, 4), plate, 0, 0, -.02, cam);
    var lens = function (x, y, r) {
      var q = new T.Group(); q.position.set(x, y, -.07); q.rotation.x = Math.PI / 2; cam.add(q);
      mesh(new T.CylinderGeometry(r, r * 1.03, .17, 48), ti, 0, -.07, 0, q);
      mesh(new T.CylinderGeometry(r * .88, r * .88, .02, 48), new T.MeshStandardMaterial({ color: '#0b0d0f', roughness: .4, metalness: .6 }), 0, -.156, 0, q);
      mesh(new T.CylinderGeometry(r * .62, r * .62, .02, 48), P('#080c1a', { roughness: .02, envMapIntensity: 2 }), 0, -.164, 0, q);
      mesh(new T.CylinderGeometry(r * .26, r * .26, .02, 32), P('#1c2c52', { roughness: .02, envMapIntensity: 2.4 }), 0, -.172, 0, q);
    };
    lens(-.82, .9, .72); lens(-.82, -.9, .72); lens(.9, 0, .72);
    var dot = function (x, y, r, c, e) {
      var d = mesh(new T.CylinderGeometry(r, r, .03, 32), P(c, { roughness: .08, emissive: e || '#000000', emissiveIntensity: e ? .25 : 0 }), x, y, -.082, cam);
      d.rotation.x = Math.PI / 2;
    };
    dot(1.15, 1.12, .3, '#efe9d6', '#fff4cf'); dot(1.15, -1.12, .28, '#0e1012'); dot(.28, 1.3, .07, '#0d0f11');

    var screen = new T.Object3D(); screen.position.z = D / 2 + .012; g.add(screen);
    var shadow = shadowPlane(9.4, 17, .2); shadow.position.z = -1.6; g.add(shadow);
    return { group: g, screen: screen, W: W, H: H };
  }

  function shadowPlane(w, h, op) {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var x = c.getContext('2d'), gr = x.createRadialGradient(128, 128, 18, 128, 128, 128);
    gr.addColorStop(0, 'rgba(7,24,31,1)'); gr.addColorStop(.55, 'rgba(7,24,31,.42)'); gr.addColorStop(1, 'rgba(7,24,31,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    var t = new T.CanvasTexture(c);
    return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, transparent: true, opacity: op, depthWrite: false, toneMapped: false }));
  }

  function grill(w, h) {
    var c = document.createElement('canvas'); c.width = 64; c.height = 512;
    var x = c.getContext('2d'); x.fillStyle = '#74797c'; x.fillRect(0, 0, 64, 512); x.fillStyle = '#16191b';
    for (var i = 0; i < 6; i++) for (var j = 0; j < 46; j++) { x.beginPath(); x.arc(6 + i * 10.4 + (j % 2 ? 5 : 0), 6 + j * 11, 1.7, 0, 7); x.fill(); }
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
    var g = new T.PlaneGeometry(w, h);
    return new T.Mesh(g, new T.MeshStandardMaterial({ map: t, metalness: .85, roughness: .42 }));
  }

  /* MacBook Pro 14": 312.6 × 221.2 mm */
  function buildMac() {
    var root = new T.Group(), W = 31.26, D = 22.12, H = .68;
    var al = M('#74797c', { roughness: .36, envMapIntensity: 1.05 });
    var base = new T.Group(); root.add(base);
    var bg = slab(W, D, .95, H, .1, 5); bg.rotateX(-Math.PI / 2);
    mesh(bg, al, 0, -H / 2, 0, base);
    var plane = function (w, d, r, m, x, y, z) { var g = new T.ShapeGeometry(rr(w, d, r), 16); g.rotateX(-Math.PI / 2); return mesh(g, m, x, y, z, base); };
    var kbW = 26.5, kbD = 11.6, kbZ = -D / 2 + 1.1 + kbD / 2;
    plane(kbW, kbD, .3, new T.MeshStandardMaterial({ color: '#0f1214', roughness: .8, metalness: .2, envMapIntensity: .3 }), 0, .012, kbZ);

    // Teclado: una InstancedMesh con las filas reales
    var u = (kbW - .7) / 15, gap = .13;
    var rows = [
      { h: .62, keys: [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1] },
      { h: 1, keys: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2] },
      { h: 1, keys: [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5] },
      { h: 1, keys: [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25] },
      { h: 1, keys: [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.75] },
      { h: 1, keys: [1, 1, 1, 1.25, 5.5, 1.25, 1, 1, 1, 1] }
    ];
    var total = rows.reduce(function (n, r) { return n + r.keys.length; }, 0);
    var kg = slab(1, 1, .12, .1); kg.rotateX(-Math.PI / 2);
    var im = new T.InstancedMesh(kg, new T.MeshStandardMaterial({ color: '#08090a', roughness: .46, metalness: 0, envMapIntensity: .22 }), total);
    var mt = new T.Matrix4(), idx = 0, z = kbZ - kbD / 2 + .38;
    rows.forEach(function (r) {
      var sum = r.keys.reduce(function (a, b) { return a + b; }, 0), x = -sum * u / 2, kd = r.h * u - gap;
      r.keys.forEach(function (k) {
        var kw = k * u - gap;
        mt.makeScale(kw, 1, kd); mt.setPosition(x + k * u / 2, .07, z + kd / 2);
        im.setMatrixAt(idx++, mt); x += k * u;
      });
      z += r.h * u;
    });
    im.instanceMatrix.needsUpdate = true; base.add(im);

    var sp = grill(.86, kbD); sp.rotation.x = -Math.PI / 2; sp.position.set(-kbW / 2 - .92, .012, kbZ); base.add(sp);
    var sp2 = sp.clone(); sp2.position.x = kbW / 2 + .92; base.add(sp2);
    var pad = P('#7f8487', { metalness: .85, roughness: .34, clearcoat: .25, clearcoatRoughness: .5 });
    plane(13.5, 8.1, .34, new T.MeshStandardMaterial({ color: '#2b2f31', metalness: .6, roughness: .5 }), 0, .012, D / 2 - 4.6);
    plane(13.42, 8.02, .3, pad, 0, .03, D / 2 - 4.6);
    var cut = mesh(new T.BoxGeometry(5.4, .1, .18), new T.MeshStandardMaterial({ color: '#2a2e30', roughness: .6 }), 0, -.08, D / 2 - .02, base);
    cut.scale.y = 1;

    var hinge = mesh(new T.CylinderGeometry(.3, .3, W * .82, 24), new T.MeshStandardMaterial({ color: '#1c1f21', metalness: .9, roughness: .4 }), 0, -.02, -D / 2 + .28, base);
    hinge.rotation.z = Math.PI / 2;

    var lid = new T.Group(), LH = 21.5, LT = .42;
    lid.position.set(0, .22, -D / 2 + .28); root.add(lid);
    mesh(slab(W, LH, .95, LT, .06, 4), al, 0, LH / 2, 0, lid);
    mesh(slab(W - .14, LH - .14, .88, .02), P('#030405', { roughness: .1, envMapIntensity: .22, clearcoat: .4 }), 0, LH / 2, LT / 2 - .001, lid);
    var screen = new T.Object3D(); screen.position.set(0, .98 + 9.8, LT / 2 + .02); lid.add(screen);

    var sh = shadowPlane(44, 33, .22); sh.rotation.x = -Math.PI / 2; sh.position.y = -H - .02; root.add(sh);
    return { group: root, lid: lid, screen: screen, W: W, D: D, LH: LH, sh: sh };
  }

  /* ── Etapa: una cámara, un canvas y planos DOM proyectados ──────────── */
  function Stage(el) {
    this.el = el; this.canvas = el.querySelector('.st-gl'); this.dom = el.querySelector('.st-dom');
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(24, 1, 1, 400);
    this.planes = []; this.w = 0; this.h = 0; this.p = 0;
    this.scene.add(new T.AmbientLight('#ffffff', .25));
    var key = new T.DirectionalLight('#ffffff', 1.5); key.position.set(-6, 12, 14); this.scene.add(key);
    try {
      this.r = new T.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
      this.r.setClearColor(0, 0);
      this.r.toneMapping = T.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.02;
      this.scene.environment = studio(this.r);
    } catch (err) { this.r = null; el.setAttribute('data-nogl', ''); }
    this._m = new T.Matrix4(); this._c = new T.Matrix4(); this._l = new T.Matrix4();
  }
  Stage.prototype.plane = function (name, obj, worldW) {
    var el = this.dom.querySelector('[data-pl="' + name + '"]');
    if (!el) return;
    var w = parseFloat(el.getAttribute('data-w')), h = parseFloat(el.getAttribute('data-h'));
    el.style.width = w + 'px'; el.style.height = h + 'px'; el.style.marginLeft = -w / 2 + 'px'; el.style.marginTop = -h / 2 + 'px';
    this.planes.push({ el: el, obj: obj, s: worldW / w });
  };
  Stage.prototype.size = function () {
    var w = this.el.clientWidth, h = this.el.clientHeight;
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    if (!w || !h) return;
    if (this.r) { this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); this.r.setSize(w, h, false); }
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    this.persp = (h / 2) / Math.tan(rad(this.cam.fov) / 2);
    this.dom.style.perspective = this.persp + 'px';
  };
  Stage.prototype.draw = function () {
    this.scene.updateMatrixWorld(); this.cam.updateMatrixWorld();
    if (this.r) this.r.render(this.scene, this.cam);
    for (var i = 0; i < this.planes.length; i++) {
      var pl = this.planes[i], s = pl.s;
      this._l.makeScale(s, -s, s);
      this._c.makeScale(1 / s, -1 / s, 1 / s);
      this._c.setPosition(0, 0, this.persp);
      this._m.copy(this._c).multiply(this.cam.matrixWorldInverse).multiply(pl.obj.matrixWorld).multiply(this._l);
      var e = this._m.elements, str = 'matrix3d(';
      for (var k = 0; k < 16; k++) str += (k ? ',' : '') + e[k].toFixed(6);
      pl.el.style.transform = str + ')';
      if (pl.el.style.visibility !== 'visible' && !pl.hide) pl.el.style.visibility = 'visible';
    }
  };
  Stage.prototype.fit = function (objW, objH, margin) {
    var t = Math.tan(rad(this.cam.fov) / 2), a = this.cam.aspect || 1;
    return Math.max(objH / (2 * t), objW / (2 * t * a)) * (margin || 1.08);
  };

  /* ── Estado de las pantallas ────────────────────────────────────────── */
  function setA(el, k, v) { if (el.getAttribute(k) !== v) el.setAttribute(k, v); }
  function within(el, root) { var y = 0; while (el && el !== root) { y += el.offsetTop; el = el.offsetParent; } return y; }
  function scrollTo(st, y) { if (st.y !== y) { st.y = y; st.inner.style.transform = 'translate3d(0,' + (-y).toFixed(1) + 'px,0)'; } }
  function dashOf(pl) {
    var d = pl.querySelector('.dash'); if (!d) return null;
    var inner = d.querySelector('.scroll-in'), sc = d.querySelector('.scroll');
    return inner ? { d: d, inner: inner, sc: sc, y: 0 } : null;
  }
  var maxScroll = function (st) { return Math.max(0, st.inner.offsetHeight - st.sc.clientHeight); };

  /* Ingesta real del iPhone (ImportData.jsx): 5% → 20% → un salto por CV → 100% → toast → /dashboard */
  var LOOP = 18.5;
  function ingest(st, t) {
    var d = st.d, candidates = t >= 10.1;
    setA(d, 'data-screen', candidates ? 'candidates' : 'import');
    setA(d, 'data-drag', t > 1.5 && t < 3 ? 'on' : 'off');
    var n = t < 3.05 ? 0 : t < 3.25 ? 1 : t < 3.45 ? 2 : 3;
    setA(d, 'data-files', String(n));
    var qn = st.qn || (st.qn = d.querySelector('[data-vb=qn]')); if (qn && st.n !== n) { qn.textContent = n + ' Archivos'; st.n = n; }
    setA(d, 'data-up', t >= 4.75 && !candidates ? 'on' : 'off');
    setA(d, 'data-press', t >= 4.5 && t < 4.75 ? 'on' : 'off');
    setA(d, 'data-toast', t >= 10.1 && t < 12.3 ? 'on' : 'off');
    var pr = t < 5.3 ? 5 : t < 6.5 ? 20 : t < 7.7 ? 47 : t < 8.9 ? 73 : 100;
    if (st.pr !== pr) {
      st.pr = pr; d.style.setProperty('--prog', pr);
      var pc = st.pc || (st.pc = d.querySelector('[data-vb=pct]')); if (pc) pc.textContent = pr + '%';
    }
    var y;
    if (!candidates) {
      var q = st.qTop === undefined || !st.qTop ? (st.qTop = within(d.querySelector('.queue'), st.inner)) : st.qTop;
      var target = Math.max(0, q - 24);
      y = target * sm(seg(t, 3, 4.1));
    } else {
      y = maxScroll(st) * sm(seg(t, 12.2, 17.2));
    }
    scrollTo(st, y);
    var tp = st.tap || (st.tap = d.querySelector('.tap'));
    var on = t >= 4.2 && t < 4.85;
    setA(d, 'data-tap', on ? 'on' : 'off');
    if (on && tp) {
      var bt = d.querySelector('.q-go');
      if (bt && bt.offsetHeight) { var top = within(bt, d) - y + bt.offsetHeight / 2 - 22; tp.style.top = top + 'px'; }
    }
  }

  /* ── Las tres etapas ────────────────────────────────────────────────── */
  var stages = {};
  function initHero(el) {
    var s = new Stage(el), ph = buildPhone('#8d9592', '#6f7a78');
    s.cam.fov = 24; s.scene.add(ph.group);
    s.plane('hero-screen', ph.screen, 6.62);
    var sheets = [0, 1, 2].map(function (i) { var o = new T.Object3D(); s.scene.add(o); s.plane('cv' + i, o, 5.2); return o; });
    var sheetEls = s.planes.slice(1);
    s.t0 = performance.now(); s.px = 0; s.py = 0;
    s.tick = function (now, dt) {
      s.size();
      var d = s.fit(9.4, 16.2, 1.02); s.cam.position.set(0, 0, d); s.cam.lookAt(0, 0, 0);
      var since = (now - s.t0) / 1000;
      var intro = reduced ? 1 : eo(clamp(since / 1.8));
      var t = window.VeeBotEngine.freeze != null ? window.VeeBotEngine.freeze : poster ? 13 : reduced ? 13 : (Math.max(0, since - 1.2)) % LOOP;
      var scr = clamp(scrollNow / vh);
      s.px += (pointer.x - s.px) * .05; s.py += (pointer.y - s.py) * .05;
      var idle = reduced ? 0 : Math.sin(since * .55) * .035;
      ph.group.rotation.y = lerp(rad(205), rad(-17), intro) + idle + s.px * .1 + scr * .85;
      ph.group.rotation.x = rad(5) + Math.cos(since * .42) * (reduced ? 0 : .018) - s.py * .06 - scr * .18;
      ph.group.rotation.z = rad(3.5) * intro - scr * .12;
      ph.group.position.y = (reduced ? 0 : Math.sin(since * .7) * .1) + scr * 1.8;
      ph.group.position.x = lerp(3.5, 0, intro);
      var st = s.dash || (s.dash = dashOf(s.planes[0].el));
      if (st) ingest(st, t);
      // Hojas de CV: entran desde la derecha, sobre el iPhone, y desaparecen en la zona de carga
      var w = ph.screen.getWorldPosition(new T.Vector3());
      sheets.forEach(function (o, i) {
        var a = seg(t, .9 + i * .24, 2.5 + i * .18), e = sm(a), pl = sheetEls[i];
        var vis = a > 0 && a < 1 && !poster;
        pl.hide = !vis;
        pl.el.style.visibility = vis ? 'visible' : 'hidden';
        if (!vis) return;
        o.position.set(lerp(9 + i * 1.1, w.x, e), lerp(5 - i * 3.2, w.y - .6, e), lerp(5 + i * .6, w.z + .6, e));
        o.rotation.set(lerp(-.25, 0, e), lerp(-.7, ph.group.rotation.y, e), lerp(.32 - i * .3, 0, e));
        var k = lerp(1, .42, e); o.scale.set(k, k, k);
        pl.el.style.opacity = String(clamp((1 - a) * 6));
      });
      s.planes[0].el.style.setProperty('--gl', (.05 + Math.abs(Math.sin(ph.group.rotation.y)) * .3).toFixed(3));
      s.draw();
    };
    return s;
  }

  var MAC_STEPS = [['candidates', .27, .46], ['analytics', .46, .64], ['twin', .64, .82], ['compare', .82, 1.01]];
  function initMac(el) {
    var s = new Stage(el), m = buildMac();
    s.cam.fov = 22; s.scene.add(m.group);
    s.plane('mac-screen', m.screen, 29.9);
    var pills = document.querySelectorAll('[data-mac-step]');
    s.tick = function () {
      s.size();
      var p = s.p, ope = sm(seg(p, .03, .25)), ang = rad(113) * ope;
      m.lid.rotation.x = Math.PI / 2 - ang;
      m.lid.position.y = lerp(.45, .22, ope);
      var cam = sm(seg(p, 0, .27));
      m.group.rotation.y = lerp(rad(-30), 0, cam);
      m.group.rotation.x = lerp(rad(4), rad(23), cam);
      // Al final la cámara queda de frente a la pantalla: el texto se lee sin deformación.
      var dEnd = s.fit(32.8, 31.6, 1), dStart = s.fit(52, 40, 1.04), lookZ = -9.84;
      var cyEnd = s.cam.aspect < 1 ? 15.4 : 12.6;
      s.cam.position.set(0, lerp(dStart * .6, cyEnd, cam), lerp(dStart * .8, lookZ + dEnd, cam));
      s.cam.lookAt(0, lerp(0, cyEnd, cam), lerp(0, lookZ, cam));
      var plEl = s.planes[0].el, st = s.dash || (s.dash = dashOf(plEl));
      plEl.style.setProperty('--off', (1 - sm(seg(p, .17, .3))).toFixed(3));
      plEl.style.setProperty('--gl', (.04 + (1 - cam) * .2).toFixed(3));
      s.planes[0].hide = ope < .06; if (ope < .06) plEl.style.visibility = 'hidden';
      var cur = 0;
      for (var i = 0; i < MAC_STEPS.length; i++) if (p >= MAC_STEPS[i][1] || i === 0) cur = i;
      if (st) {
        setA(st.d, 'data-screen', MAC_STEPS[cur][0]);
        var sp = seg(p, MAC_STEPS[cur][1] + .02, MAC_STEPS[cur][2] - .02);
        if (MAC_STEPS[cur][0] === 'compare') setA(st.d, 'data-cmp', '4');
        scrollTo(st, maxScroll(st) * sm(sp));
      }
      for (var j = 0; j < pills.length; j++) setA(pills[j], 'data-on', String(j === cur));
      s.draw();
    };
    return s;
  }

  function initCmp(el) {
    var s = new Stage(el), ph = buildPhone('#33434a', '#3c4f57');
    s.cam.fov = 24; s.scene.add(ph.group);
    s.plane('cmp-screen', ph.screen, 6.62);
    var cards = document.querySelectorAll('.cmp-side .cc'), bar = document.querySelector('.cmp-bar'), steps = document.querySelectorAll('.cmp-steps span');
    s.tick = function () {
      s.size();
      var p = s.p, d = s.fit(8.6, 15.6, 1.02);
      s.cam.position.set(0, 0, d); s.cam.lookAt(0, 0, 0);
      var enter = sm(seg(p, 0, .13)), sway = sm(seg(p, .13, 1));
      ph.group.rotation.y = lerp(rad(180 + 34), rad(-24), enter) + lerp(0, rad(50), sway);
      ph.group.rotation.x = lerp(rad(10), rad(-6), sway);
      ph.group.rotation.z = lerp(rad(-8), rad(7), sway);
      var plEl = s.planes[0].el, st = s.dash || (s.dash = dashOf(plEl));
      plEl.style.setProperty('--gl', (.05 + Math.abs(Math.sin(ph.group.rotation.y)) * .28).toFixed(3));
      var cmp = p < .16 ? 0 : p < .29 ? 1 : p < .4 ? 2 : p < .52 ? 3 : 4;
      if (st) {
        setA(st.d, 'data-cmp', String(cmp));
        var a = st.a || (st.a = st.d.querySelector('[data-vb=sel-a]')), b = st.b || (st.b = st.d.querySelector('[data-vb=sel-b]'));
        if (a) { var va = cmp >= 1 ? 'c2' : ''; if (a.value !== va) a.value = va; }
        if (b) { var vb = cmp >= 2 ? 'c3' : ''; if (b.value !== vb) b.value = vb; }
        setA(st.d, 'data-press', p >= .375 && p < .4 ? 'on' : 'off');
        var res = st.d.querySelector('.cp-res'), sel = st.d.querySelector('.cp-sel');
        var y0 = sel && sel.offsetHeight ? Math.max(0, within(sel, st.inner) + sel.offsetHeight + 24 - st.sc.clientHeight) : 0;
        var y1 = maxScroll(st);
        var y = cmp < 4 ? y0 * sm(seg(p, .12, .18)) : lerp(y0, y1, sm(seg(p, .54, .96)));
        scrollTo(st, y);
      }
      var ca = sm(seg(p, .16, .24)), cb = sm(seg(p, .29, .37));
      if (cards[0]) { cards[0].style.setProperty('--o', ca.toFixed(3)); cards[0].style.setProperty('--x', ((1 - ca) * -48).toFixed(1) + 'px'); cards[0].style.setProperty('--sv', (.91 * sm(seg(p, .2, .34))).toFixed(3)); }
      if (cards[1]) { cards[1].style.setProperty('--o', cb.toFixed(3)); cards[1].style.setProperty('--x', ((1 - cb) * 48).toFixed(1) + 'px'); cards[1].style.setProperty('--sv', (.84 * sm(seg(p, .33, .46))).toFixed(3)); }
      if (bar) {
        bar.style.setProperty('--o', sm(seg(p, .34, .4)).toFixed(3));
        bar.style.setProperty('--wo', sm(seg(p, .6, .66)).toFixed(3));
        var act = p < .44 ? 0 : p < .48 ? 1 : p < .54 ? 2 : 3;
        for (var i = 0; i < steps.length; i++) setA(steps[i], 'data-st', i < act ? 'done' : i === act ? 'on' : 'idle');
      }
      s.draw();
    };
    return s;
  }

  /* ── Tabla → Excel → archivo: todo lo interpola CSS desde --p y --q ──── */
  function tickMorph(pin, mp, p) {
    var a = seg(p, .06, .52), b = sm(seg(p, .6, .92));
    mp.style.setProperty('--p', a.toFixed(4));
    mp.style.setProperty('--q', b.toFixed(4));
  }

  /* ── Bucle principal ────────────────────────────────────────────────── */
  var vh = 900, scrollNow = 0, poster = false, pointer = { x: 0, y: 0 }, last = 0, root;
  var defs = [
    { key: 'hero', host: function () { return null; }, stage: '[data-st=hero]', init: initHero },
    { key: 'mac', pin: '.mac-pin', stage: '[data-st=mac]', init: initMac, posterP: .55 },
    { key: 'cmp', pin: '.cmp-pin', stage: '[data-st=cmp]', init: initCmp, posterP: .8 }
  ];
  function pinP(el) {
    var r = el.getBoundingClientRect(), span = r.height - vh;
    return span > 40 ? clamp(-r.top / span) : clamp((vh - r.top) / (vh + r.height));
  }
  function measureVH() {
    var ih = window.innerHeight;
    poster = ih > 1500;
    var next = poster ? 900 : ih;
    if (!measureVH.w || Math.abs(next - vh) > 120 || measureVH.w !== window.innerWidth) {
      vh = next; measureVH.w = window.innerWidth;
      document.documentElement.style.setProperty('--vh', String(vh));
    }
    if (root) { if (poster) root.setAttribute('data-poster', ''); else root.removeAttribute('data-poster'); }
  }
  var nav = { secs: [], links: [], glide: null, hover: null };
  function setupNav() {
    nav.links = [].slice.call(root.querySelectorAll('.nb-l'));
    nav.glide = root.querySelector('.nb-glide');
    nav.secs = nav.links.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); });
    nav.links.forEach(function (a) {
      a.addEventListener('mouseenter', function () { nav.hover = a; glideTo(a); });
    });
    var pill = root.querySelector('.nb-pill');
    if (pill) pill.addEventListener('mouseleave', function () { nav.hover = null; nav.cur = null; });
    root.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (!a) return;
      var id = a.getAttribute('href').slice(1), el = id && document.getElementById(id);
      if (!el) { e.preventDefault(); return; }
      e.preventDefault();
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 80, behavior: reduced ? 'auto' : 'smooth' });
    });
  }
  function glideTo(a) { if (!nav.glide || !a) return; nav.glide.style.opacity = '1'; nav.glide.style.left = a.offsetLeft + 'px'; nav.glide.style.width = a.offsetWidth + 'px'; }
  function tickNav() {
    setA(root, 'data-scrolled', String(scrollNow > 40));
    var active = null;
    for (var i = 0; i < nav.secs.length; i++) { var s = nav.secs[i]; if (s && s.getBoundingClientRect().top <= vh * .45) active = nav.links[i]; }
    active = active || nav.links[0];
    for (var j = 0; j < nav.links.length; j++) setA(nav.links[j], 'data-on', String(nav.links[j] === active));
    if (!nav.hover && nav.cur !== active) { nav.cur = active; glideTo(active); }
    var top = root.querySelector('.fb-top');
    if (top) { var max = Math.max(1, document.documentElement.scrollHeight - vh); top.style.setProperty('--sp', clamp(scrollNow / max).toFixed(3)); }
  }
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(.05, (now - last) / 1000); last = now;
    scrollNow = window.scrollY || document.documentElement.scrollTop || 0;
    tickNav();
    var k = 1 - Math.exp(-dt * 11);
    defs.forEach(function (d) {
      var el = d.el || (d.el = document.querySelector(d.stage)); if (!el) return;
      var r = el.getBoundingClientRect();
      var near = r.bottom > -vh * .6 && r.top < vh * 1.6;
      if (!near && !poster) return;
      if (!d.s) { d.s = d.init(el); if (d.pin) d.pinEl = document.querySelector(d.pin); }
      if (d.pinEl) { var target = poster ? d.posterP : pinP(d.pinEl); d.s.p += (target - d.s.p) * (poster ? 1 : k); if (Math.abs(target - d.s.p) < .0004) d.s.p = target; }
      if (r.bottom > 0 && r.top < vh || poster) d.s.tick(now, dt);
    });
    var pinM = morph.pin || (morph.pin = document.querySelector('.mp-pin')), mp = morph.el || (morph.el = document.querySelector('.mp'));
    if (pinM && mp) {
      var t = poster ? .46 : pinP(pinM); morph.p = morph.p === undefined ? t : morph.p + (t - morph.p) * k;
      tickMorph(pinM, mp, morph.p);
    }
  }
  var morph = {};
  function start() {
    root = document.querySelector('.lp');
    if (!root) { setTimeout(start, 60); return; }
    if (root.getAttribute('data-started')) return;
    root.setAttribute('data-started', '1');
    T = window.THREE;
    measureVH();
    // Sin three.js: las pantallas reales siguen visibles, sin el cuerpo 3D ni las animaciones ligadas a él.
    if (!T) { root.setAttribute('data-no3d', ''); defs.length = 0; }
    window.addEventListener('resize', measureVH);
    window.addEventListener('pointermove', function (e) { pointer.x = (e.clientX / window.innerWidth) * 2 - 1; pointer.y = (e.clientY / window.innerHeight) * 2 - 1; }, { passive: true });
    setupNav();
    if ('IntersectionObserver' in window && !poster) {
      root.classList.add('rvk');
      var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
      root.querySelectorAll('.rv').forEach(function (n) { io.observe(n); });
    }
    last = performance.now();
    requestAnimationFrame(frame);
  }
  window.VeeBotEngine = { start: start };
})();
