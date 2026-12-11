// @ts-nocheck
// Modelo de la cabeza del Digital Twin: puerto de `makeHead` (docs/prototype-engine3d/particles.js), el código que se
// iteró hasta quedar aprobado (perfil, relieve, luz, peinado, anteojos, barba…). Se conserva con los mismos números y el
// mismo orden de sorteos, así que con la misma semilla da los mismos puntos que el prototipo hasta la barba inclusive
// (ver la prueba de equivalencia en la bitácora de M6). Por eso va sin tipos internos: la interfaz tipada es
// `headModel.ts` → `buildHead` en `head.ts`.
//
// M10 corrige defectos que el prototipo ya traía. En el mentón, el cuello y los hombros (lo de arriba no cambia): (1) la línea de la barbilla de Carlos medía ±0.62 con una mandíbula de ±0.40 y dejaba una hilera
// de puntos fuera de la cara; (2) el cuello arrancaba en y = −0.88, dentro de la barba o del mentón, en vez de debajo
// de él; (3) los hombros eran un arco rígido con una nube de puntos sueltos debajo. Ahora el cuello nace del mentón,
// los hombros son una curva suave que se apaga hacia afuera y el pecho es un punteado que se desvanece con la luz.
// Y en la coronilla de Carlos, que tenía un vacío justo en el centro: (4) el contorno se repartía uniforme en y, y la
// coronilla, casi horizontal, quedaba sin puntos (una muesca); (5) ningún mechón de pelo cruzaba el centro (todos
// arrancaban a ≥ 0.03 de él); (6) la piel era al azar, sin garantía de cobertura; y (7) el recorte final borraba al azar
// de todos los tipos, trazos finos incluidos. Ahora: contorno por longitud de arco, mechones que cruzan el centro, piel y
// pelo corto en rejilla con jitter (sin celdas vacías) y el sobrante se saca del pelo y del cuello. Solo Carlos (`B`):
// María no cambia.
//
// Puntos en "unidades de cabeza" (mentón y = −1, coronilla y = +1): [x, y, z, tipo, extra, luz, parpadeo, ángulo]
//   tipo: 0 piel · 1 contorno · 2 rasgos · 3 pelo raíz · 4 pupila · 5 boca · 6 cuello · 7 detalle cálido ·
//         8 accesorio · 9 pelo punta · 10 pelo medio
//   extra: 1 labio inferior · 2 ceja · 3 línea central de la boca
//   variante 0 = María (rostro redondo y juvenil, media melena pulida con raya al costado, aro de perla)
//   variante 1 = Carlos (mandíbula cuadrada, pelo corto, barba con borde definido, anteojos)
// Regla de diseño: ninguna forma triangular o en V en el cuello o el pecho.

const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const cl1 = (v) => (v < -1 ? -1 : v > 1 ? 1 : v);
const smooth = (t) => t * t * (3 - 2 * t);

export function makeHeadPoints(variant: number, N: number, rnd: () => number): number[][] {
    var B = variant === 1;
    var jaw = B ? [.4, .74] : [.17, .72], jp = B ? .42 : .8;
    var hw = function (y) {
      if (y >= 1 || y <= -1) return 0;
      if (y > .2) { var t = (y - .2) / .8; return jaw[1] * Math.sqrt(Math.max(0, 1 - t * t)); }
      if (!B) {
        if (y > -.6) {                                                                                  // mejillas llenas: lo más ancho está a la altura de la nariz
          var ua = (y + .6) / .8, sm = function (q) { return q * q * (3 - 2 * q); };
          return ua < .65 ? .62 + .18 * sm(ua / .65) : .8 - .08 * sm((ua - .65) / .35);
        }
        var va = (-.6 - y) / .4; return .62 * Math.sqrt(1 - va * va);                                   // mentón redondo
      }
      var u = (y + 1) / 1.2, s = u * u * (3 - 2 * u);
      return jaw[0] + (jaw[1] - jaw[0]) * Math.pow(s, jp);
    };
    var zBase = function (x, y) { var w = hw(y); return w > .001 ? .8 * Math.sqrt(Math.max(0, 1 - (x / w) * (x / w))) : 0; };
    /* María tiene relieve: nariz que sobresale, arcos de las cejas, órbitas hundidas, pómulos, labios y mentón. */
    var zA = function (x, y) {
      var z = zBase(x, y); if (z <= 0) return 0;
      var ax = Math.abs(x), g = function (cx, cy, rx, ry) { var dx = (ax - cx) / rx, dy = (y - cy) / ry; return Math.exp(-(dx * dx + dy * dy)); };
      var nb = clamp((.24 - y) / .56); nb = nb * nb * (3 - 2 * nb);
      if (y < .24 && y > -.4) z += .2 * nb * Math.exp(-Math.pow(ax / (.05 + .05 * nb), 2)) * clamp((y + .4) / .08);
      return z + .04 * g(.32, .33, .26, .07) - .025 * g(.32, .14, .15, .09) + .045 * g(.4, -.22, .22, .2) + .04 * g(0, -.57, .2, .09) + .035 * g(0, -.9, .18, .09);
    };
    var zOf = B ? zBase : zA;
    /* luz desde arriba a la izquierda: 0 = sombra, 1 = iluminado (según la inclinación de la superficie) */
    var litA = function (x, y) {
      var e = .025, dzx = (zOf(x + e, y) - zOf(x - e, y)) / (2 * e), dzy = (zOf(x, y + e) - zOf(x, y - e)) / (2 * e);
      var d = (.5 * dzx - .55 * dzy + .67) / Math.sqrt(dzx * dzx + dzy * dzy + 1);
      return d < 0 ? 0 : d > 1 ? 1 : d;
    };
    var pts = [], J = function (a) { return (rnd() - .5) * a; }, n = function (share) { return Math.round(N * share); };
    var push = function (x, y, z, k, e, bl, ang) {
      var w = hw(y), nx = w > .02 ? cl1(x / w) : 0;
      var sh = B ? .66 + .5 * (.6 * (z / .8) - .5 * nx) : .56 + .55 * litA(x, y);
      pts.push([x, y, z, k, e || 0, sh < .42 ? .42 : sh > 1.12 ? 1.12 : sh, bl === undefined ? 99 : bl, ang === undefined ? 99 : ang]);
    };
    var PI = Math.PI, i, s, sd, u, a, y;
    var bez = function (p0, p1, p2, t) { var q = 1 - t; return [q * q * p0[0] + 2 * q * t * p1[0] + t * t * p2[0], q * q * p0[1] + 2 * q * t * p1[1] + t * t * p2[1]]; };
    /* Puntos repartidos parejo a lo largo de una curva (t ∈ [0,1] → [x, y, z]): líneas limpias en vez de nubes. */
    var line = function (cnt, f, k, e, jit, bl, dash) {
      for (var q = 0; q < cnt; q++) {
        var t = (q + rnd() * .7) / cnt, c = f(t), ang;
        if (dash) { var c1 = f(Math.min(1, t + .015)), c0 = f(Math.max(0, t - .015)); ang = Math.atan2(c1[1] - c0[1], c1[0] - c0[0]); }
        push(c[0] + J(jit || 0), c[1] + J(jit || 0), c[2], k, e, bl, ang);
      }
    };
    /* Mechón: curva cúbica con ondas que crecen hacia las puntas. Color por tramo: raíz (3) → medio (10) → punta (9). */
    var strand = function (P0, P1, P2, P3, cnt, wave, zf) {
      for (var q = 0; q < cnt; q++) {
        var t = (q + rnd() * .7) / cnt, it = 1 - t;
        var x = it * it * it * P0[0] + 3 * it * it * t * P1[0] + 3 * it * t * t * P2[0] + t * t * t * P3[0];
        var yy = it * it * it * P0[1] + 3 * it * it * t * P1[1] + 3 * it * t * t * P2[1] + t * t * t * P3[1];
        var dx = 3 * it * it * (P1[0] - P0[0]) + 6 * it * t * (P2[0] - P1[0]) + 3 * t * t * (P3[0] - P2[0]);
        var dy = 3 * it * it * (P1[1] - P0[1]) + 6 * it * t * (P2[1] - P1[1]) + 3 * t * t * (P3[1] - P2[1]);
        var L = Math.sqrt(dx * dx + dy * dy) || 1, w = wave * Math.sin(t * 13 + P0[0] * 7 + P3[1] * 3) * (.25 + .75 * t);
        x += -dy / L * w; yy += dx / L * w;
        var tt = t + J(.16);
        push(x + J(.012), yy + J(.012), zf(t, x, yy), tt < .48 ? 3 : tt < .86 ? 10 : 9, 0, undefined, Math.atan2(dy, dx));
      }
    };

    // contorno
    // En Carlos los puntos van por longitud de arco (la mandíbula, uniforme en y; la bóveda, uniforme en el ángulo): uniforme en y
    // dejaba la coronilla, casi horizontal, sin puntos. Una sola tirada por punto, igual que antes.
    for (i = 0; i < n(B ? .1 : .06); i++) { y = B ? (u = rnd(), u < .5 ? -1 + u * 2.4 : .2 + .8 * Math.sin((u - .5) * PI)) : -.6 + rnd() * 1.6; sd = rnd() < .5 ? -1 : 1; push(sd * hw(y) + J(.012), y + J(.01), 0, 1); }
    if (!B) line(n(.03), function (t) { var q = PI * t, c = Math.cos(q), sn = Math.sin(q); return [.62 * c, -.6 - .4 * sn, 0]; }, 1, 0, .008);   // mentón
    // piel: relleno más denso donde la cara es ancha
    var m = n(B ? .12 : .2), tries = 0;
    /* Relleno parejo (rejilla con jitter) dentro de la silueta entre y0 e y1: cubre todo sin celdas vacías. Usa su propio
       generador (una tirada del principal para sembrarlo). `kw` achica el ancho; `ok` filtra; `put` agrega cada punto. */
    var rnd2 = null;
    var evenFill = function (cnt, y0, y1, kw, ok, put) {
      if (!rnd2) { var s2 = Math.floor(rnd() * 2147483646) + 1; rnd2 = function () { return (s2 = (s2 * 16807) % 2147483647) / 2147483647; }; }
      var area = 0, yy, out = [], gx, gy, px, py, g = 0, q;
      for (yy = y0; yy < y1; yy += .01) area += 2 * hw(yy + .005) * kw * .01;
      var cs = Math.sqrt(area / cnt);
      for (gy = y0; gy < y1; gy += cs) for (gx = -.8; gx < .8; gx += cs) { px = gx + (.15 + rnd2() * .7) * cs; py = gy + (.15 + rnd2() * .7) * cs; if (py < y1 && Math.abs(px) < hw(py) * kw && ok(px, py)) out.push([px, py]); }
      while (out.length > cnt) out.splice(Math.floor(rnd2() * out.length), 1);
      while (out.length < cnt && g++ < 4000) { px = (rnd2() * 2 - 1) * .8; py = y0 + rnd2() * (y1 - y0); if (Math.abs(px) < hw(py) * kw && ok(px, py)) out.push([px, py]); }
      for (q = 0; q < out.length; q++) put(out[q][0], out[q][1]);
    };
    if (B) {
      evenFill(m, -1, 1, 1, function () { return true; }, function (px, py) { push(px, py, zOf(px, py), 0); });
      // pelo corto: un punteado de raíces en la coronilla (como el cuero cabelludo de María), con su línea de nacimiento
      evenFill(n(.045), .62, 1, 1, function (px, py) { return py > .62 + .05 * Math.sin(px * 5); }, function (px, py) { push(px, py, zOf(px, py) + .03, 3); });
      m = 0;
    }
    while (m > 0 && tries++ < 30000) {
      y = -1 + rnd() * 2; if (rnd() > hw(y) / .72) continue;
      var x = (rnd() * 2 - 1) * hw(y);
      if (!B && y > .6 + .05 * Math.sin(x * 5)) continue;          // línea de nacimiento del pelo
      if (!B && rnd() > .4 + .6 * Math.pow(litA(x, y), 1.1)) continue;   // puntillismo: la forma aparece por la luz
      push(x, y, zOf(x, y), 0); m--;
    }
    // pómulos: un poco más de piel donde la luz los marca
    for (i = 0; i < n(B ? .016 : .006); i++) { sd = rnd() < .5 ? -1 : 1; var cx0 = sd * (.4 + J(.16)), cy0 = -.1 + J(.16); push(cx0, cy0, zOf(cx0, cy0) + .02, 0); }

    var nw = B ? 1.3 : .82, ex, ey, ez;
    if (!B) {
      /* ── María: ojos con delineado alado y pestañas, cejas arqueadas ── */
      var erx = .155, eup = .074, elo = .056;
      for (sd = -1; sd <= 1; sd += 2) {
        ex = sd * .33; ey = .135; ez = zOf(ex, ey) + .04;
        line(n(.016), function (t) { var q = PI * t; return [ex + Math.cos(q) * erx, ey + Math.sin(q) * eup + .06 * sd * Math.cos(q) * erx, ez]; }, 2, 0, .004, ey);            // párpado superior
        line(n(.009), function (t) { var q = PI * (1 + t); return [ex + Math.cos(q) * erx, ey + Math.sin(q) * elo + .06 * sd * Math.cos(q) * erx, ez]; }, 2, 0, .004, ey);       // inferior
        line(n(.008), function (t) { var q = PI * (.1 + .8 * t); return [ex + Math.cos(q) * erx * .9, ey + .02 + Math.sin(q) * eup * 1.55 + .06 * sd * Math.cos(q) * erx, ez]; }, 2);   // pliegue
        line(n(.011), function (t) { return [ex + sd * (erx + .06 * t), ey + .014 + .04 * Math.pow(t, 1.4), ez]; }, 7, 0, .003);               // delineado alado
        for (i = 0; i < 6; i++) {                                                                                                                    // pestañas
          a = PI * (.08 + .5 * i / 5);
          var lx = ex + sd * Math.cos(a) * erx, ly = ey + Math.sin(a) * eup, ldx = sd * (.5 + .5 * Math.cos(a)), ldy = .35 + .65 * Math.sin(a);
          for (var q = 1; q <= 3; q++) push(lx + ldx * .02 * q, ly + ldy * .02 * q, ez, 2, 0, ey);
        }
        line(n(.012), function (t) { var q = 2 * PI * t; return [ex + Math.cos(q) * .07, ey + Math.sin(q) * .07, ez + .01]; }, 2, 0, .003, ey);   // iris
        for (i = 0; i < n(.008); i++) { a = rnd() * 2 * PI; var r = Math.sqrt(rnd()) * .037; push(ex + Math.cos(a) * r, ey + Math.sin(a) * r, ez + .02, 4, 0, ey); }
        line(n(.017), function (t) { var bx = sd * (.12 + .5 * t); return [bx, .326 + .042 * Math.sin(PI * Math.pow(t, .9)) - .02 * t, zOf(bx, .34) + .04]; }, 2, 2, .006, undefined, true);   // ceja
        line(n(.013), function (t) { var bx = sd * (.13 + .46 * t); return [bx, .303 + .04 * Math.sin(PI * Math.pow(t, .9)) - .018 * t, zOf(bx, .32) + .04]; }, 2, 2, .005, undefined, true);
      }
    } else {
      /* ── Carlos: ojos más angostos, cejas gruesas y rectas ── */
      var brx = .132, bup = .056, blo = .04;
      for (sd = -1; sd <= 1; sd += 2) {
        ex = sd * .3; ey = .125; ez = zOf(ex, ey) + .04;
        for (i = 0; i < n(.024); i++) { a = rnd() * 6.2832; push(ex + Math.cos(a) * brx, ey + Math.sin(a) * (Math.sin(a) > 0 ? bup : blo), ez, 2, 0, ey); }
        for (i = 0; i < n(.012); i++) { a = rnd() * 6.2832; push(ex + Math.cos(a) * .056, ey + Math.sin(a) * .056, ez + .01, 2, 0, ey); }
        for (i = 0; i < n(.01); i++) { a = rnd() * 6.2832; var rb = Math.sqrt(rnd()) * .03; push(ex + Math.cos(a) * rb, ey + Math.sin(a) * rb, ez + .02, 4, 0, ey); }
        for (i = 0; i < n(.03); i++) {
          u = rnd();
          var bx = sd * (.1 + .42 * u), by = .3 + .03 * (1 - Math.pow((u - .5) / .5, 2)) + J(.04);
          push(bx, by, zOf(bx, by) + .04, 2, 2);
        }
      }
    }
    // nariz: puente, aletas y punta
    if (!B) {
      line(n(.012), function (t) { var yy = .2 - .52 * t; return [0, yy, zOf(0, yy) + .012]; }, 2, 0, .01);                                    // dorso
      for (sd = -1; sd <= 1; sd += 2) {
        line(n(.01), function (t) { var xx = sd * (.045 + .042 * Math.sin(PI * (.05 + .75 * t))), yy = -.22 - .11 * t; return [xx, yy, zOf(xx, yy) + .012]; }, 2, 0, .004);   // aletas
        for (i = 0; i < 3; i++) push(sd * .042 + J(.012), -.335 + J(.01), zOf(sd * .042, -.335) + .01, 2);                                    // fosas
      }
      line(n(.003), function (t) { var xx = (2 * t - 1) * .03; return [xx, -.352, zOf(xx, -.33) + .012]; }, 2, 0, .003);   // base de la punta
    } else {
    for (i = 0; i < n(.012); i++) { y = .22 - rnd() * .44; push(J(.012), y, zOf(0, y) + .04 + (.22 - y) * .22, 2); }
    for (i = 0; i < n(.022); i++) { sd = rnd() < .5 ? -1 : 1; u = rnd(); push(sd * (.045 + .11 * nw * Math.sin(PI * u)), -.2 - .15 * u, zOf(0, -.3) + .2 - u * .06, 2); }
    for (i = 0; i < n(.006); i++) { sd = rnd() < .5 ? -1 : 1; push(sd * .07 * nw + J(.02), -.335 + J(.014), zOf(0, -.3) + .12, 2); }
    }

    // boca (el labio inferior se abre al hablar: extra 1; la línea central se abre la mitad: extra 3)
    var mw = B ? .155 : .19, fm = function (x, yy) { return zOf(x, yy) + (B ? .05 : .015); };
    var lipTop = B ? function (v) { return -.545 + .026 * Math.pow(1 - v * v, .8) - .01 * Math.exp(-Math.pow(v / .15, 2)) + .03 * v * v; }
                   : function (v) { return -.532 + .055 * Math.pow(1 - v * v, .75) - .02 * Math.exp(-Math.pow(v / .16, 2)) + .014 * v * v; };
    var lipMid = function (v) { return (B ? -.575 : -.585) + (B ? .03 : .014) * v * v; };
    var lipBot = B ? function (v) { return -.575 - .034 * Math.pow(1 - v * v, .8) + .03 * v * v; }
                   : function (v) { return -.585 - .085 * Math.pow(1 - v * v, .8) + .014 * v * v; };
    line(n(B ? .014 : .03), function (t) { var v = 2 * t - 1; return [mw * v, lipTop(v), fm(mw * v, lipTop(v))]; }, 5, 0, .004);
    line(n(B ? .01 : .02), function (t) { var v = 2 * t - 1; return [mw * v, lipMid(v), fm(mw * v, lipMid(v))]; }, 5, 3, .004);
    line(n(B ? .012 : .03), function (t) { var v = 2 * t - 1; return [mw * v, lipBot(v), fm(mw * v, lipBot(v))]; }, 5, 1, .004);
    if (!B) {
      for (i = 0; i < n(.006); i++) { u = rnd() * 1.6 - .8; var ly2 = lipMid(u) - rnd() * (lipMid(u) - lipBot(u)) * .9; push(mw * u, ly2, fm(mw * u, ly2), 5, 1); }
      for (i = 0; i < 5; i++) push(-.08 + i * .04, -.628 - .008 * Math.sin(i), fm(0, -.63) + .02, 8, 1);        // brillo del labio
      for (i = 0; i < 3; i++) push(.27 + J(.012), -.47 + J(.012), zOf(.27, -.47) + .03, 7);                    // lunar
    }
    // orejas
    for (sd = -1; sd <= 1; sd += 2) { if (!B && sd < 0) continue; for (i = 0; i < n(.006); i++) { u = rnd(); push(sd * (hw(.1) + .02 + .06 * Math.sin(PI * u)), .2 - .44 * u, -.05, 2); } }

    if (!B) {
      /* ── María: media melena pulida hasta los hombros, raya al costado; el lado derecho va recogido detrás de la oreja ── */
      var part = .2;
      var lerp2 = function (P, Q, w) { return [P[0] + (Q[0] - P[0]) * w, P[1] + (Q[1] - P[1]) * w]; };
      /* abanico: mechones paralelos entre un borde interior (pegado a la cabeza) y uno exterior */
      var fan = function (In, Out, ws, cnt, wave, zf) {
        for (var wi = 0; wi < ws.length; wi++) strand(lerp2(In[0], Out[0], ws[wi]), lerp2(In[1], Out[1], ws[wi]), lerp2(In[2], Out[2], ws[wi]), lerp2(In[3], Out[3], ws[wi]), cnt, wave, zf);
      };
      var zSide = function (t, x, yy) { return t < .55 ? zOf(x, yy) * .75 + .05 : .05 + .14 * smooth((t - .55) / .45); };
      var zTuck = function (t, x, yy) { return t < .8 ? zOf(x, yy) * .6 - .02 : -.1; };
      var zBack = function () { return -.22; };
      var zTop = function (t, x, yy) { return zOf(x, yy) * .7 + .07; };
      // lado izquierdo: cae pegado a la cara hasta el hombro, con las puntas hacia adentro
      fan([[-.62, .78], [-.88, .45], [-.88, -.4], [-.68, -1.12]], [[-.56, 1.08], [-1.08, .92], [-1.1, -.35], [-.86, -1.3]], [.04, .24, .46, .7, .95], n(.0125), .02, zSide);
      // lado derecho: recogido detrás de la oreja, que queda a la vista
      fan([[.34, .98], [.64, .85], [.76, .5], [.74, .05]], [[.28, 1.1], [.84, 1.0], [.98, .55], [.92, .0]], [.05, .35, .65, .95], n(.011), .015, zTuck);
      fan([[.78, .05], [.8, -.3], [.66, -.8], [.5, -1.2]], [[.94, .0], [1.03, -.4], [.92, -.95], [.76, -1.3]], [.1, .4, .7, .95], n(.009), .02, zBack);
      // coronilla lisa y flequillo de lado
      fan([[part, 1.03], [-.05, 1.1], [-.35, 1.1], [-.64, .8]], [[part, 1.1], [-.2, 1.16], [-.66, 1.1], [-.86, .7]], [.1, .5, .9], n(.011), .012, zTop);
      fan([[part, 1.03], [.4, 1.08], [.58, 1.0], [.68, .8]], [[part, 1.1], [.5, 1.16], [.86, 1.1], [.94, .66]], [.1, .5, .9], n(.011), .012, zTop);
      fan([[part, 1.04], [-.1, .96], [-.56, .72], [-.78, .2]], [[part, 1.1], [-.3, 1.08], [-.84, .8], [-.9, .05]], [.05, .35, .65, .95], n(.011), .012, zTop);
      // cuero cabelludo: el pelo arranca en la línea de nacimiento
      var sc2 = n(.05), st2 = 0;
      while (sc2 > 0 && st2++ < 30000) {
        y = .56 + rnd() * .46; var scx = (rnd() * 2 - 1) * hw(y) * 1.02;
        if (y < .6 + .05 * Math.sin(scx * 5)) continue;
        push(scx, y, zOf(scx, y) + .05, 3); sc2--;
      }
      line(n(.005), function (t) { return [part + .004, .9 + .13 * t, zOf(part, .95) + .09]; }, 10, 0, .004);   // la raya
      // arito de perla en la oreja que queda a la vista
      var ax = hw(-.08) + .065;
      line(n(.006), function (t) { var q = 2 * PI * t; return [ax + Math.cos(q) * .036, -.27 + Math.sin(q) * .036, -.05]; }, 8, 0, .003);
      for (i = 0; i < 3; i++) push(ax + J(.012), -.27 + J(.012), -.05, 8);
    } else {
      /* ── Carlos: pelo corto, barba con borde definido y anteojos ── */
      for (s = 0; s < 24; s++) {
        sd = s % 2 ? -1 : 1;
        var h0 = [(rnd() - .5) * .2, 1.03 + J(.03)], h1 = [sd * .56, 1.0 + J(.04)], h2 = [sd * (.7 + J(.05)), .28 + .3 * rnd()];
        for (i = 0; i < n(.0055); i++) { u = rnd(); var hq = bez(h0, h1, h2, u); push(hq[0] + J(.015), hq[1], zOf(hq[0], hq[1]) * .6 + .02, 3); }
      }
      for (i = 0; i < n(.012); i++) { sd = rnd() < .5 ? -1 : 1; y = -.02 + rnd() * .3; push(sd * (.655 + J(.03)), y, zOf(sd * .6, y), 3); }
      // barba: la patilla baja por la mejilla hacia el bigote; hueco para la boca
      var cheekT = function (t) { return [.66 - .4 * t, -.04 - .42 * Math.pow(t, 1.25)]; };
      var cheekX = function (yy) { if (yy >= -.04) return .66; if (yy <= -.46) return .26; return .66 - .4 * Math.pow((-.04 - yy) / .42, .8); };
      for (sd = -1; sd <= 1; sd += 2) line(n(.014), function (t) { var c = cheekT(t); return [sd * c[0], c[1], zOf(sd * c[0], c[1]) + .03]; }, 3, 0, .006);
      for (sd = -1; sd <= 1; sd += 2) line(n(.012), function (t) { return [sd * (.05 + .23 * t), -.455 - .02 * Math.sin(PI * t) - .025 * t, zOf(sd * .1, -.46) + .04]; }, 3, 0, .008);   // bigote
      var bm = n(.13), bt = 0;
      while (bm > 0 && bt++ < 40000) {
        y = -.98 + rnd() * .94; var bxx = (rnd() * 2 - 1) * hw(y) * .97, ax2 = Math.abs(bxx);
        if (y > -.46 && ax2 < cheekX(y)) { if (!(y < -.43 && y > -.51 && ax2 < .27 && ax2 > .05)) continue; }   // mejilla libre (solo patilla y bigote)
        if (Math.pow(bxx / .3, 2) + Math.pow((y + .58) / .115, 2) < 1) continue;                                  // boca
        push(bxx, y, zOf(bxx, y) + .02, 3); bm--;
      }
      var chinW = hw(-.985) - .012;                                                                              // la hilera termina donde termina la mandíbula
      line(n(.012), function (t) { var gx2 = (2 * t - 1) * chinW; return [gx2, -.97 - .03 * Math.sin(PI * t), zOf(gx2, -.9) * .6]; }, 3, 0, .006);
      // anteojos: dos aros continuos, puente y patillas
      for (sd = -1; sd <= 1; sd += 2) {
        var gx = sd * .3, gy = .125, gz = zOf(gx, gy) + .1;
        line(n(.04), function (t) { var q = 2 * PI * t; return [gx + Math.cos(q) * .23, gy + Math.sin(q) * .19, gz]; }, 8, 0, .003);
        line(n(.012), function (t) { return [sd * (.53 + (hw(.1) - .51) * t), .17 - .02 * t, gz - t * (gz + .05)]; }, 8, 0, .004);
      }
      line(n(.012), function (t) { var bx3 = -.07 + .14 * t; return [bx3, .2 + .03 * (1 - Math.pow(bx3 / .07, 2)), zOf(0, .2) + .12]; }, 8, 0, .003);
    }

    // cuello, hombros y pecho. El cuello nace del borde de abajo del mentón (en Carlos la mandíbula es plana en y = −1; en
    // María, el mentón redondo) y se abre hacia la base en una curva (Bézier) que entra tangente al hombro, sin codo; los hombros salen de ahí en una curva suave
    // (casi plana junto al cuello, más inclinada hacia la punta) con la luz decreciente hacia afuera.
    var nk = B ? .27 : .32, flare = .19, nb0 = nk + flare, yJoin = -1.42, sh0 = 1.05;
    var chinY = function (ax) { return B ? -1 : -.6 - .4 * Math.sqrt(Math.max(0, 1 - (ax / .62) * (ax / .62))); };
    var yTop = chinY(nk) - .012;
    var shY = function (ax) { var q = clamp((ax - nb0) / sh0); return yJoin - .15 * q - .2 * q * q * q; };
    for (sd = -1; sd <= 1; sd += 2) line(n(B ? .017 : .02), function (t) { var c = bez([nk, yTop], [nk, yJoin + .02], [nb0, yJoin - .015], t); return [sd * c[0], c[1], 0]; }, 6, 0, .006);
    for (i = 0; i < n(B ? .014 : .016); i++) { y = yTop - Math.pow(rnd(), 1.3) * (yTop - yJoin); push((rnd() * 2 - 1) * (nk - .02), y, .3, 6); }
    var shK = pts.length;
    for (sd = -1; sd <= 1; sd += 2) line(n(B ? .026 : .02), function (t) { var ax = nb0 + sh0 * t; return [sd * ax, shY(ax), 0]; }, 6, 0, .004);
    for (i = shK; i < pts.length; i++) pts[i][5] = .5 + .55 * (1 - smooth(clamp((Math.abs(pts[i][0]) - nb0) / sh0)));
    for (i = 0; i < n(B ? .028 : .018); i++) {
      var cx2 = (rnd() * 2 - 1) * (nb0 + sh0), cd = Math.pow(rnd(), 1.4);
      push(cx2, shY(Math.abs(cx2)) - cd * .7, -.1, 6);
      pts[pts.length - 1][5] = .95 - .5 * cd;
    }

    // Exactamente N puntos: se completa con piel o se recorta al azar.
    while (pts.length < N) { y = -1 + rnd() * 2; if (rnd() > hw(y) / .72) continue; var xx = (rnd() * 2 - 1) * hw(y); push(xx, y, zOf(xx, y), 0); }
    if (B && pts.length > N) {
      // El sobrante sale del pelo y del cuello (muy densos, sobran sin que se note); recortar al azar de todo borraba
      // trazos finos de los anteojos y los ojos.
      var pool = [], k2, j2, tmp, dead = {}, extra = pts.length - N;
      for (k2 = 0; k2 < pts.length; k2++) if (pts[k2][3] === 3 || pts[k2][3] === 6) pool.push(k2);
      if (pool.length > extra) {
        for (k2 = 0; k2 < extra; k2++) { j2 = k2 + Math.floor(rnd() * (pool.length - k2)); tmp = pool[k2]; pool[k2] = pool[j2]; pool[j2] = tmp; dead[pool[k2]] = 1; }
        pts = pts.filter(function (p, ix) { return !dead[ix]; });
      }
    }
    while (pts.length > N) pts.splice(Math.floor(rnd() * pts.length), 1);
    return pts;
  }

