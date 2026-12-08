/* VeeBot — fondo vivo ("de caos a orden"): los datos de los CVs flotan sueltos en el hero y se van
   ordenando a medida que se recorre la página: tabla, órbita sobre la MacBook, versus, la cabeza del
   candidato (Digital Twin), la "V" de la misión y, al final, el robot de VeeBot. Un solo canvas 2D fijo detrás
   del contenido; el mouse aparta y conecta puntos, y el scroll deja una estela según la profundidad de cada uno.
   La cabeza mira hacia el mouse, parpadea, piensa antes de responder, mueve la boca cuando el gemelo habla, está
   rodeada por las etiquetas que salen de su CV (se encienden cuando la respuesta las usa) y recibe un haz de
   puntos desde el pasaje que la respalda. El guion lo lleva escenas.js a través de window.VeeBotTwin. */
(function () {
  'use strict';
  /* Secciones en el orden de la página. Cada una tiene su forma (estado): 0 caos · 1 tabla · 2 órbita sobre la MacBook · 3 versus · 4 cabeza · 5 la V · 6 calma · 7 el robot.
     ORD dice qué forma toma cada posición: tras el hero viene la cabeza del Digital Twin y la tabla (Excel) pasa a ir después del comparador. */
  var SECTIONS = ['hero', 'DigitalTwin', 'analytics', 'comparator', 'data', 'mision', 'pricing', 'cierre'];
  var ORD = [0, 4, 2, 3, 1, 5, 6, 7], HEADPOS = ORD.indexOf(4);
  var RAMP = [null, [.9, .7], [.9, .7], [.9, .7], [.9, .7], [.9, .7], [.9, .7], [1.2, .75]];  // [dónde empieza, cuánto dura] el paso a cada estado
  var ALPHA = [1, .92, .8, .85, 1, .95, .46, 1];   // intensidad por estado
  var QUIET = [.2, .3, 1, 1, 1, .2, 1, 1];        // intensidad detrás de la columna de texto izquierda
  var LIGHT = ['#0B7A75', '#E8702A', '#107C41', '#3C5661'];
  var DARK = ['#4FD6BF', '#F6A468', '#5FD09A', '#CFEDEA'];
  /* Cabeza: color de cada tipo (0 piel · 1 contorno · 2 rasgos · 3 pelo raíz · 4 pupila · 5 boca · 6 cuello · 7 detalle cálido · 8 accesorio · 9 pelo punta · 10 pelo medio) por candidato. */
  var HCOL = [[0, 0, 3, 2, 3, 1, 0, 1, 3, 1, 0], [1, 1, 3, 1, 3, 3, 1, 0, 0, 1, 1]];
  var HA = [1, 1.7, 1.6, 1.35, 2.4, 1.6, .85, 2.4, 1.9, 1.7, 1.45];   // opacidad por tipo
  var HS = [1.08, 1.2, 1.3, 1.12, 1.5, 1.35, .95, 1.5, 1.3, 1.25, 1.15]; // tamaño por tipo

  /* Robot de VeeBot (Favicon.png) como grilla de 96 × 99 celdas: _ vacío · o contorno · t cuerpo · n naranja · p violeta · e ojos y sonrisa · d pantalla oscura.
     Cada letra lleva su cantidad de repeticiones; las filas van separadas por comas. Se incrusta para no depender de leer píxeles de la imagen. */
  var LOGO_RLE = '_17o4_54o4_17,_16o6_52o6_16,_15o2t4o2_51o2t2do2_15,_15o2t4o2_50o2t4o2_15,_15o2t4o2_50o2t4o2_15,_15o2t4o2_51o2t2do2_15,_16o2t2o2_52o2d3o2_15,_16o2to2_54o2do2_16,_17o3_13o31_12o3_17,_18o2_10o36_10o3_17,_18o2_8o5t15n10d2t3do4_8o3_17,_18o2_7o3t8n20tdt5do3_7o3_17,_18o2_6o2t10n20tdt7do2_6o3_17,_17o3_5o2t11n20tdt8do2_5o3_17,_17o3_4o2t13n19tdt9do2_4o3_17,_17o3_3o2t14n19tdt10do2_3o3_17,_17o3_3o2t16n17d2t10do2_3o3_17,_18o2_2o2t11dt17d8t10do2_2o3_17,_18o2_2o2t9d5t12d14t7d2o2_o2_18,_18o5t8d13t3d18t7d2o4_18,_18o4dt7d36t6d3o3_18,_18o2d3t6d6t4d28t5d5o2_17,_17o2d4t6d5t6d27t5d6o2_16,_16o2t3d2t5d5t3e3t2d14t2e2t2d6t6d2t2d2o2_15,_15o2tn2td2t5d5te6t2d12te6d6t6d2n3do2_15,_15o2no2td2t5d5te7td12te6td5t6d2n3to2_15,_15o6d2t5d5te7td11t2e7d5t6d2n3tdo2_14,_14o4_2o2dt5d5te7td11t2e7d5t6d2n4do2_14,_14o4_2o2dt5d5te7td12te6td6t4d3n4do2_14,_14o4_2o2dt5d5te6t2d12te6td13n3tdo2_14,_14o4_2o2dt5d6t2e3t2d14t2e2t2d14n3tdo2_14,_14o4_o2d2t5d7t4d17t3d9p4d3pn2tdo2_14,_5o6_3o2to3d3t5d40p4d3pn2tdo2_3o6_5,_5o6_3o2tnopd3t5d40p4d3p2nto2_4o7_4,_5o2t2o2_4o2tnpd3t5d14td9td15p4d3pn2to2_4o2t3o2_4,_5o2t2o2_4o2dtpd3t5d13te2td6tetd14p4d3pntdo2_4o2t3o2_4,_5o2t2o2_4o2d6t5d13t2e3tdt2e3td14p4d7o2_4o2t3o2_4,_5o2to3_5o4d3t6d14te8d15p2d2pd4o4_5o3to2_5,_6o3_8o4d2t6d16te3t2d16p2d2pd3o4_8o3_6,_6o3_11o2dt7d36p3dp2d2o2_11o2_7,_6o3_12o2dt7d34p6d2o2_12o3_6,_7o2_13o2t8d32p7do2_13o2_7,_7o3_12o2dt9d28p3dp4d2o2_12o3_7,_7o9_7o2dt9d2t13p8d3pd5p2tdo2_7o9_7,_8o10_5o2d2t8d2t12p3t3p3d3pd4p2d3o2_5o10_8,_10o9_5o3dt4dt2d2t15d4p2d3pd2p3d3o2_5o9_10,_o4_11o4_5o3d2t5d2t12p9d3p4d3o3_5o4_12o2_2,o6_11o4_6o3d3t2d2t16p5d3pd4o4_5o4_11o6,o2n3o11_3o3_6o5d29o6_6o4_4o10n2o2,o2n4o11_2o4_7o6d25o5_7o4_2o11n4o2,o2n3o13_3o3_9o4dtd21o2_10o4_2o13n3o2,o2n2o2_9o4_3o3_11o2t10d11o2_10o4_2o4_9o2n2o2,o5_11o4_2o3_10o2dt10d11o2_9o4_2o4_11o2po2,_2o3_12o3_3o13d24o13_3o3_13o3_,_2o2_13o7do10d26o9d2o7_13o2_2,_2o2_11o3d2o3d4t9d2t9dt9d2t10d4o3d2o3_11o2_2,_2o2_10o3t5d2tdtn8t2dt9dt9d2n9td5t4do4_9o2_2,_2o2_9o2t7d2td2tn8td2t8dt8d2tn9d2t2d2n5tdo3_8o2_2,_2o2_8o2t7d2t3d2n8t2d2t7d2t6d3n9td2t2d2tn6d2o2_7o2_2,_2o2_7o2t8d2t3d2tn9d2t9dt5d2tn8td2t3d3n7do2_7o2_2,_2o2_6o2dt8d2t4d3t3d2tn2td7t3d8n2td9t4d2n7tdo2_6o2_2,_2o2_6o2t9d2t4d2t2n3tdn3tdt8dt4d2n3tdn4td2t5d2n8d2o2_5o2_2,_2o3_5o2t9d2t5d2tn3tdn3td2t4d4t3d2tn3tdn4td2t5d2n2tn5tdo2_5o2_2,_2o4_3o2t6dt3d2t5d2tn3tdn4tdt11d2n4tdn3td2t6d2ntd2n5do2_4o3_2,_3o4_o2dt5d3td3t6d2tn2tdn3t2d2t9d3tn3tdn2td3t5d3td4tn3d2o2_o4_3,_4o5d2t4d8t7d6t4d3t9d14t6d9n3d3o5_4,_5o5dt4d8t7d2t3dtn3td3t7d4tn3tdt2d2t7d8tn3d2o5_5,_9o2t5d3td3t8d2ntdn4t3d2t5d3t2n4tdntd2t7d3t2d2tn4do2_9,_9o2dt5d2td3t8d2t2dn4t3d2t5d2t3n4tdnd2t8d3ntdtn4tdo2_9,_10o2t8d3t9d4n4t2ntd2t3d3n2tn4td4t4d2t2d3pt6nd2o2_9,_10o2dt7d3t4dt4d4n4t2n2d3t2d2tn2dn4td3t4d8p5tntdo2_10,_10o2d2t6d3t10d3n4t2n2td2td3n3dn4td3t4dt4d3ptp4td2o2_10,_11o2dt6d3t5dt4d3n4t2n3d5tn3dn4td2t5dt3pd3pt2p2td2o2_11,_12o2d2t4d3t5dt5d2tn3t2n3td4n3t3n3d3t5dt3pd3ptp2d3o2_12,_13o3d3td9t3d32t3d8t2d4o3_12,_14o5d4t4d2t3dt2d2t3d2t2n2td2n2t3dt3d3td2t3d2t2pd5o5_14,_16o5d2t4d2t3dt2d3n2t2n5dn6dtnd3t2d2t3d2p3d3o6_15,_19o3dt4d2t3dt3d2tnt2n12dt2d3t2d2t3d2p3d2o3_19,_21o2dt3d2t3dt3d3t3n5tn5tdtd3t3d2t2d3p2d2o2_21,_22o2t3d2t3dt4d3t2n5dn5td4t4d2t2d3p2do2_22,_22o2dt2d7t3d4tn5dtn4td4tp2td7pd2o2_22,_23o2dt2d5t5d3tn5dtnp2ntd3tp4d6p2d2o2_22,_23o2d2t2d3t7d3nt2n2dtnp2t2d3p5d5p2d2o2_23,_24o2d2td2t8d3tn4dtnp2ntd2tp7d2p2d2o2_24,_25o2dtd2t4d26p3d2pd2o2_25,_26o2d3t4d26p3d5o2_25,_26o2d3t4d4t2d2tp8d3pd6p2d4o2_26,_27o3d2t2d5t2d3p7td2p2d6p2d3o2_27,_28o3d3td4t3d3p6d3p2d5pd3o3_28,_30o3d4t5d3tp4d3p6d5o3_29,_31o3d3t6d3p3td3p6d3o3_31,_33o3d4t3d3p3d3p5d3o4_32,_34o5d8ptd8o5_34,_36o6d12o6_36,_39o18_39,_42o12_42,_96,_96,_96';
  var LCLS = [null,
    { c: '#CFEDEA', a: .88, s: 1.55, w: 2.3 },   // 1 contorno
    { c: '#4FD6BF', a: .8, s: 1.7, w: 1 },       // 2 cuerpo
    { c: '#F6A468', a: .92, s: 1.85, w: 1.3 },   // 3 naranja
    { c: '#A58BEA', a: .88, s: 1.75, w: 1.3 },   // 4 violeta
    { c: '#9AF4FF', a: 1, s: 2.35, w: 3.8 },     // 5 ojos y sonrisa
    { c: '#3A8C93', a: .46, s: 1.3, w: .2 }];    // 6 pantalla
  var LKEY = { _: 0, o: 1, t: 2, n: 3, p: 4, e: 5, d: 6 };
  var LOGOC = LCLS.map(function (l) { return l ? l.c : '#fff'; });

  var cv, ctx, root, els = [], W = 0, H = 0, dpr = 1, P = [], FONT = 'system-ui, sans-serif', ftEl = null, logoEl = null;
  var mouse = { x: 0, y: 0, on: false }, still = false, poster = false, last = 0, lastY = 0, clock = 0;
  var HV = { cand: 0, cx: 0, cy: 0, sc: 1, yaw: 0, pitch: 0, speak: 0, think: 0, blink: 0, t: 0, px: 0, py: 0, gx: 0, gy: 0, cy_: 1, sy: 0, cp: 1, sp: 0 };
  var FL = { x: 0, y: 0, w: 300, h: 309 };
  var TAG = { a: [], w: {}, g: 0, cand: -1 };
  var LG = null;   // celdas del robot y sus pesos, se decodifican una sola vez

  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var cl1 = function (v) { return v < -1 ? -1 : v > 1 ? 1 : v; };
  var smooth = function (t) { return t * t * (3 - 2 * t); };

  /* ── La cabeza ─────────────────────────────────────────────────────────────
     Puntos en 3D en "unidades de cabeza": mentón y = −1, coronilla y = +1. Cada punto guarda [x, y, z, tipo, extra, luz, parpadeo]:
     `extra` 1 = labio inferior · 2 = ceja; `luz` oscurece el lado derecho y da volumen; `parpadeo` es la altura del párpado (99 = no parpadea).
     `variant` 0 = María (rostro redondo y juvenil de mejillas llenas, ojos grandes, cejas rectas y gruesas, media melena pulida con raya al costado, aro de perla) · 1 = Carlos (mandíbula cuadrada, pelo corto, barba con borde definido, anteojos). */
  function makeHead(variant, N, rnd) {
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
    for (i = 0; i < n(B ? .1 : .06); i++) { y = B ? -1 + rnd() * 2 : -.6 + rnd() * 1.6; sd = rnd() < .5 ? -1 : 1; push(sd * hw(y) + J(.012), y + J(.01), 0, 1); }
    if (!B) line(n(.03), function (t) { var q = PI * t, c = Math.cos(q), sn = Math.sin(q); return [.62 * c, -.6 - .4 * sn, 0]; }, 1, 0, .008);   // mentón
    // piel: relleno más denso donde la cara es ancha
    var m = n(B ? .12 : .2), tries = 0;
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
        var h0 = [sd * (.03 + rnd() * .1), 1.03 + J(.03)], h1 = [sd * .56, 1.0 + J(.04)], h2 = [sd * (.7 + J(.05)), .28 + .3 * rnd()];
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
      line(n(.012), function (t) { var gx2 = -.62 + 1.24 * t; return [gx2, -.97 - .03 * Math.sin(PI * t), zOf(gx2, -.9) * .6]; }, 3, 0, .006);
      // anteojos: dos aros continuos, puente y patillas
      for (sd = -1; sd <= 1; sd += 2) {
        var gx = sd * .3, gy = .125, gz = zOf(gx, gy) + .1;
        line(n(.04), function (t) { var q = 2 * PI * t; return [gx + Math.cos(q) * .23, gy + Math.sin(q) * .19, gz]; }, 8, 0, .003);
        line(n(.012), function (t) { return [sd * (.53 + (hw(.1) - .51) * t), .17 - .02 * t, gz - t * (gz + .05)]; }, 8, 0, .004);
      }
      line(n(.012), function (t) { var bx3 = -.07 + .14 * t; return [bx3, .2 + .03 * (1 - Math.pow(bx3 / .07, 2)), zOf(0, .2) + .12]; }, 8, 0, .003);
    }

    // cuello, hombros y busto (se desvanece hacia abajo)
    var nk = B ? .27 : .32;
    for (i = 0; i < n(.05); i++) { sd = rnd() < .5 ? -1 : 1; y = -.88 - rnd() * .62; push(sd * (nk + J(.012)), y, 0, 6); }
    for (i = 0; i < n(.02); i++) { y = -.9 - rnd() * .6; push((rnd() * 2 - 1) * (nk - .01), y, .3, 6); }
    for (i = 0; i < n(B ? .06 : .04); i++) { sd = rnd() < .5 ? -1 : 1; u = rnd(); push(sd * (nk + 1.05 * u), -1.4 - .34 * Math.pow(u, 1.6), 0, 6); }
    for (i = 0; i < n(B ? .04 : .025); i++) { var bx2 = (rnd() * 2 - 1) * 1.3; var top = -1.4 - .34 * Math.pow(Math.max(0, (Math.abs(bx2) - nk) / 1.05), 1.6); push(bx2, top - rnd() * .8, -.1, 6); }

    // Exactamente N puntos: se completa con piel o se recorta al azar.
    while (pts.length < N) { y = -1 + rnd() * 2; if (rnd() > hw(y) / .72) continue; var xx = (rnd() * 2 - 1) * hw(y); push(xx, y, zOf(xx, y), 0); }
    while (pts.length > N) pts.splice(Math.floor(rnd() * pts.length), 1);
    return pts;
  }

  /* El robot: decodifica la grilla una vez y reparte `count` puntos según el peso de cada celda (el contorno y los ojos llevan más). */
  function logoSamples(count, rnd) {
    if (!LG) {
      var rows = LOGO_RLE.split(','), cells = [], cum = [], tot = 0;
      rows.forEach(function (line, y) {
        var x = 0;
        line.replace(/([_otnpedc])(\d*)/g, function (m, ch, nn) {
          var len = nn ? +nn : 1, k = LKEY[ch] || 0;
          for (var j = 0; j < len; j++, x++) if (k) { tot += LCLS[k].w; cum.push(tot); cells.push([x, y, k]); }
          return '';
        });
      });
      LG = { w: 96, h: rows.length, cells: cells, cum: cum, tot: tot };
    }
    var out = [], i, r, lo, hi, mid, c;
    for (i = 0; i < count; i++) {
      r = rnd() * LG.tot; lo = 0; hi = LG.cum.length - 1;
      while (lo < hi) { mid = (lo + hi) >> 1; if (LG.cum[mid] < r) lo = mid + 1; else hi = mid; }
      c = LG.cells[lo];
      out.push([(c[0] + rnd()) / LG.w, (c[1] + rnd()) / LG.h, c[2]]);
    }
    return out;
  }

  function build() {
    var wide = window.innerWidth;
    var tall = window.innerHeight;
    poster = tall > 1500;                          // vista de lienzo: el marco es la página entera
    W = wide; H = poster ? 900 : tall;
    var full = poster ? Math.max(tall, root.offsetHeight) : H;
    dpr = poster ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    cv.style.position = poster ? 'absolute' : 'fixed';
    cv.style.height = full + 'px';
    cv.width = Math.round(W * dpr); cv.height = Math.round(full * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var seed = 7;
    var rnd = function () { return (seed = (seed * 16807) % 2147483647) / 2147483647; };
    var mobile = W < 760;
    var N = mobile ? 1700 : 4200;
    var i;

    var headA = makeHead(0, N, rnd), headB = makeHead(1, N, rnd);
    var perm = []; for (i = 0; i < N; i++) perm.push(i);
    for (i = N - 1; i > 0; i--) { var jx = Math.floor(rnd() * (i + 1)), tmp = perm[i]; perm[i] = perm[jx]; perm[jx] = tmp; }
    var nLogo = N - Math.ceil(N / 12), logo = logoSamples(nLogo, rnd), li = 0;

    var cols = [[.06, .15], [.24, .18], [.45, .07], [.55, .17], [.75, .18]];
    P = [];
    for (i = 0; i < N; i++) {
      var z = .45 + rnd() * .75, t = [];
      // 0 · caos
      t.push([rnd() * W, rnd() * H]);
      // 1 · tabla: cada punto ocupa una celda
      var col = i % cols.length, row = Math.floor(rnd() * 14), c = cols[col];
      var fill = col === 2 ? .8 : .45 + ((row * 7 + col * 3) % 5) / 9;
      t.push([W * (c[0] + rnd() * c[1] * fill), H * (.12 + row * .058) + (rnd() - .5) * 4]);
      // 2 · órbita alrededor de la MacBook (ángulo, anillo)
      t.push([rnd() * Math.PI * 2, 1 + (i % 3) * .17 + (rnd() - .5) * .05]);
      // 3 · versus: dos grupos (ángulo, radio, lado) y un puente
      var side = i % 2, bridge = rnd() < .07;
      t.push(bridge ? [W * (.3 + rnd() * .4), H * (.47 + rnd() * .06), side, 1] : [rnd() * Math.PI * 2, Math.sqrt(rnd()), side, 0]);
      // 4 · la cabeza (se calcula en 3D cada cuadro)
      t.push([0, 0]);
      // 5 · la V de VeeBot, a la derecha del texto de la misión
      var arm = i % 2, v = rnd(), wob = (rnd() - .5) * W * (mobile ? .05 : .03);
      var x0 = mobile ? (arm ? .88 - v * .38 : .12 + v * .38) : (arm ? .93 - v * .13 : .67 + v * .13);
      t.push([W * x0 + wob, H * (.15 + v * .46) + (rnd() - .5) * 14]);
      // 6 · calma
      t.push([rnd() * W, rnd() * H]);
      // 7 · el robot del pie de página (uno de cada doce queda flotando alrededor)
      t.push([rnd() * W, rnd() * H]);
      var k = rnd();
      P.push({ t: t, h: [headA[perm[i]], headB[perm[i]]], lg: i % 12 === 0 ? null : logo[li++], z: z, x: t[0][0], y: t[0][1], vx: 0, vy: 0, size: .8 + z * 1.7, color: k < .66 ? 0 : k < .8 ? 1 : k < .9 ? 2 : 3, page: i % 55 === 0, ph: rnd() * 6.28 });
    }
    P.sort(function (p, q) { return p.color - q.color; });
    els = SECTIONS.map(function (id) { return document.getElementById(id); });
    ftEl = els[7]; logoEl = root.querySelector('[data-ft-logo]');
  }

  /* Dónde está el hueco del robot (relativo a la pantalla; en la vista de lienzo, relativo al pie). */
  function logoFrame() {
    if (!logoEl) logoEl = root.querySelector('[data-ft-logo]');
    if (!logoEl) return false;
    var r = logoEl.getBoundingClientRect();
    if (r.width < 60) return false;
    var top = poster && ftEl ? ftEl.getBoundingClientRect().top : 0;
    FL.x = r.left; FL.y = r.top - top; FL.w = r.width; FL.h = r.height;
    return true;
  }

  /* Posición en pantalla de un punto de la cabeza (ya rotada hacia el mouse). */
  function headXY(x, y, z) {
    var x1 = x * HV.cy_ + z * HV.sy, z1 = -x * HV.sy + z * HV.cy_;
    var y1 = y * HV.cp - z1 * HV.sp, z2 = y * HV.sp + z1 * HV.cp;
    var f = 1 / (1 - z2 * .16);
    return [HV.cx + x1 * HV.sc * f, HV.cy - y1 * HV.sc * f, z2];
  }

  function headTarget(p) {
    var d = p.h[HV.cand], x = d[0], y = d[1], k = d[3];
    if (d[6] < 90) y = d[6] + (y - d[6]) * (1 - HV.blink * .94);            // parpadeo
    if (k === 4) { x += HV.gx * .055; y += HV.gy * .04; }                   // la mirada sigue al mouse (o se va arriba al pensar)
    else if (k === 2 && d[4] === 2) y += HV.think * .04;                    // cejas arriba al pensar
    if (k === 5) { var o = HV.speak * (.3 + .7 * Math.abs(Math.sin(HV.t * 8.5 + d[0] * 1.1))) * (.75 + .25 * Math.sin(HV.t * 2.2)); y += (d[4] === 1 ? -.07 : d[4] === 3 ? -.032 : .012) * o; }
    return headXY(x, y, d[2]);
  }

  function target(p, k, time) {
    var d = p.t[k];
    if (k === 0 || k === 6 || (k === 7 && !p.lg)) {
      var s = k === 0 ? 1 : .5;
      return [d[0] + Math.sin(time * .35 * s + p.ph) * 22 * p.z, d[1] + Math.cos(time * .28 * s + p.ph * 1.7) * 18 * p.z];
    }
    if (k === 2) {
      var a = d[0] + time * .08 * (d[1] > 1.12 ? -1 : 1);
      return [W * .5 + Math.cos(a) * W * .34 * d[1], H * .54 + Math.sin(a) * H * .34 * d[1]];
    }
    if (k === 3) {
      if (d[3]) return [d[0], d[1] + Math.sin(time + p.ph) * 5];
      var cx = d[2] ? .84 : .16, an = d[0] + time * (d[2] ? -.16 : .16), r = d[1] * Math.min(W * .15, H * .34);
      return [W * cx + Math.cos(an) * r, H * .5 + Math.sin(an) * r];
    }
    if (k === 4) return headTarget(p);
    if (k === 7) {
      // el robot respira; los ojos lo siguen al mouse
      var g = p.lg, ox = 0, oy = Math.sin(time * .8) * FL.h * .012;
      if (g[2] === 5) {
        var mx = mouse.on ? mouse.x : FL.x + FL.w / 2, my = mouse.on ? mouse.y : FL.y + FL.h / 2;
        ox = cl1((mx - FL.x - FL.w / 2) / (W * .5)) * FL.w * .02; oy += cl1((my - FL.y - FL.h / 2) / (H * .5)) * FL.h * .012;
      }
      return [FL.x + g[0] * FL.w + ox + Math.sin(time * 1.1 + p.ph) * .7, FL.y + g[1] * FL.h + oy + Math.cos(time * .9 + p.ph) * .7];
    }
    return [d[0], d[1]];
  }

  /* Estado continuo 0–7: cada sección pasa al suyo mientras su borde superior recorre su tramo de pantalla. */
  function stateFromScroll() {
    var s = 0;
    for (var i = 1; i < els.length; i++) {
      if (!els[i]) { els[i] = document.getElementById(SECTIONS[i]); if (!els[i]) continue; }
      s += smooth(clamp((H * RAMP[i][0] - els[i].getBoundingClientRect().top) / (H * RAMP[i][1])));
    }
    return Math.min(7, s);
  }

  /* Dónde va la cabeza, hacia dónde mira y si está hablando. */
  function headFrame(time, steps) {
    var tw = window.VeeBotTwin || {};
    HV.cand = tw.cand || 0; HV.t = time;
    var r = tw.head;
    // En la vista de lienzo la posición es local a la sección: `offsetY` se suma al dibujar cada punto.
    if (poster || !r || r.w < 40) { HV.cx = W * .5; HV.cy = H * .52; HV.sc = H * .31; }
    else {
      HV.sc = Math.max(40, Math.min(r.h * .31, W * .19));
      HV.cx = r.x + r.w / 2; HV.cy = r.y + r.h * .46;
    }
    var mx = mouse.on ? mouse.x : HV.cx, my = mouse.on ? mouse.y : HV.cy;
    var idle = steps ? 1 : 0;
    var ty = cl1((mx - HV.cx) / (W * .5)) * .5 + Math.sin(time * .45) * .05 * idle;
    var tp = cl1((my - HV.cy) / (H * .5)) * .22 + Math.sin(time * .37) * .025 * idle + Math.sin(time * 6) * .014 * HV.speak;
    var k = steps ? Math.min(1, .1 * steps) : 1;
    HV.yaw += (ty - HV.yaw) * k; HV.pitch += (tp - HV.pitch) * k;
    HV.speak += ((tw.speak ? 1 : 0) - HV.speak) * Math.min(1, .15 * (steps || 1));
    HV.think += ((tw.think ? 1 : 0) - HV.think) * Math.min(1, .1 * (steps || 1));
    var bt = (time + (HV.cand ? 1.9 : 0)) % 4.7;
    HV.blink = steps && bt < .15 ? Math.sin(Math.PI * bt / .15) : 0;
    HV.px = cl1((mx - HV.cx) / (W * .35)); HV.py = cl1((my - HV.cy) / (H * .35));
    HV.gx = HV.px * (1 - HV.think) + .85 * HV.think; HV.gy = HV.py * (1 - HV.think) - .9 * HV.think;
    HV.cy_ = Math.cos(HV.yaw); HV.sy = Math.sin(HV.yaw); HV.cp = Math.cos(HV.pitch); HV.sp = Math.sin(HV.pitch);
    HV.sc *= 1 + Math.sin(time * 1.3) * .004;
    HV.cy += Math.sin(time * .6) * 3;
    return tw;
  }

  function pill(x, y, w, h) {
    var r = h / 2;
    ctx.beginPath(); ctx.moveTo(x - w / 2 + r, y - r); ctx.lineTo(x + w / 2 - r, y - r); ctx.arc(x + w / 2 - r, y, r, -1.5708, 1.5708);
    ctx.lineTo(x - w / 2 + r, y + r); ctx.arc(x - w / 2 + r, y, r, 1.5708, 4.7124); ctx.closePath();
  }

  /* Constelación del CV: las etiquetas giran alrededor de la cabeza; la que usa la respuesta se enciende y se conecta con ella.
     Lo que el CV no dice aparece como una etiqueta punteada que no se une a nada. */
  function drawTags(tw, time, pal, dark, offsetY, steps, hh) {
    var tags = tw.tags, n = tags ? tags.length : 0;
    if (!n || W < 760 || HV.sc < 70) return;
    if (TAG.cand !== HV.cand) { TAG.cand = HV.cand; TAG.a = []; }
    var ac = pal[HV.cand ? 1 : 0], ink = dark ? '#CFEDEA' : '#16323B', bg = dark ? 'rgba(7,24,31,.78)' : 'rgba(255,255,255,.9)';
    var rx = HV.sc * 1.0, ry = HV.sc * 1.12, i;
    ctx.font = '700 11.5px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var order = [];
    for (i = 0; i < n; i++) {
      var th = time * .12 + (i / n) * 6.2832 + (HV.cand ? .5 : 0), dz = Math.sin(th);
      order.push({ i: i, th: th, dz: dz });
    }
    order.sort(function (a, b) { return a.dz - b.dz; });               // primero las del fondo
    var fore = headXY(HV.cand ? .2 : -.2, .6, .7);
    for (var o = 0; o < n; o++) {
      var it = order[o], tg = tags[it.i], on = tg.on ? 1 : 0;
      TAG.a[it.i] = (TAG.a[it.i] || 0) + (on - (TAG.a[it.i] || 0)) * (steps ? Math.min(1, .14 * steps) : 1);
      var lit = TAG.a[it.i], sc = (.8 + .2 * (it.dz + 1) / 2 * 1.1) * (1 + .14 * lit);
      var x = HV.cx + Math.cos(it.th) * rx, y = HV.cy + offsetY + Math.sin(it.th) * ry * .96 - HV.sc * .06;
      var w = TAG.w[tg.t] || (TAG.w[tg.t] = ctx.measureText(tg.t).width), pw = (w + 20) * sc, ph = 22 * sc;
      var al = (.6 + .28 * (it.dz + 1) / 2 + .12 * lit) * hh;
      if (lit > .04) {
        // hilo punteado hacia la frente
        ctx.fillStyle = ac;
        for (var q = 0; q < 9; q++) {
          var u = (q / 9 + time * .5) % 1, mx2 = (x + fore[0]) / 2, my2 = Math.min(y, fore[1] + offsetY) - 30, v2 = 1 - u;
          ctx.globalAlpha = Math.sin(Math.PI * u) * .9 * lit * hh;
          ctx.beginPath(); ctx.arc(v2 * v2 * x + 2 * v2 * u * mx2 + u * u * fore[0], v2 * v2 * y + 2 * v2 * u * my2 + u * u * (fore[1] + offsetY), 1.5, 0, 6.2832); ctx.fill();
        }
      }
      ctx.globalAlpha = Math.min(1, al * (dark ? .95 : 1));
      pill(x, y, pw, ph);
      ctx.fillStyle = lit > .5 ? ac : bg; ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = ac; ctx.globalAlpha = Math.min(1, al * (.5 + .5 * lit)); ctx.stroke();
      ctx.globalAlpha = Math.min(1, al + .1);
      ctx.fillStyle = lit > .5 ? (dark ? '#04231F' : '#fff') : ink;
      ctx.save(); ctx.translate(x, y + .5); ctx.scale(sc, sc); ctx.fillText(tg.t, 0, 0); ctx.restore();
    }
    // Lo que el CV no dice
    var gg = tw.ghost ? 1 : 0;
    TAG.g += (gg - TAG.g) * (steps ? Math.min(1, .1 * steps) : 1);
    if (TAG.g > .02 && tw.ghost) {
      var label = tw.ghost + ' · no figura', gw = ctx.measureText(label).width + 26, gx = HV.cx, gy = HV.cy + offsetY - HV.sc * 1.3 + Math.sin(time * 1.4) * 2.5;
      ctx.globalAlpha = TAG.g * hh; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.3;
      pill(gx, gy, gw, 26); ctx.fillStyle = dark ? 'rgba(7,24,31,.82)' : 'rgba(255,255,255,.92)'; ctx.fill();
      ctx.strokeStyle = dark ? '#F6C177' : '#B45F09'; ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = dark ? '#F6C177' : '#8A4604'; ctx.fillText(label, gx, gy + .5);
    }
  }

  function draw(s, time, steps, offsetY, count, dyScroll) {
    var dark = root.getAttribute('data-theme') === 'dark';
    var pal = dark ? DARK : LIGHT;
    var i0 = Math.floor(s), i1 = Math.min(7, i0 + 1), fr = s - i0, f = smooth(fr);
    var k0 = ORD[i0], k1 = ORD[i1];                    // forma de cada posición
    var base = (ALPHA[k0] + (ALPHA[k1] - ALPHA[k0]) * f) * (dark ? 1 : 1.2);
    var grow = dark ? 1 : 1.18;
    var quietK = QUIET[k0] + (QUIET[k1] - QUIET[k0]) * f;
    var mobile = W < 760;
    var hh = clamp(1 - Math.abs(s - HEADPOS));        // cuánto de la cabeza hay en pantalla
    var fl = clamp(s - 6);                            // cuánto del robot final
    if (fl > 0 && !logoFrame()) fl = 0;
    var tw = hh > 0 ? headFrame(time, steps) : null;
    var mx = mouse.on ? mouse.x : W / 2, my = mouse.on ? mouse.y : H / 2;
    var kSpring = .012 + .05 * hh + .035 * fl;
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';

    // Resplandor suave detrás de la cabeza: le da presencia sin tapar los puntos.
    if (hh > .3) {
      var gcy = HV.cy + offsetY;
      var gl = ctx.createRadialGradient(HV.cx, gcy, 0, HV.cx, gcy, HV.sc * 1.5);
      gl.addColorStop(0, (dark ? 'rgba(79,214,191,' : 'rgba(11,122,117,') + (.12 * hh).toFixed(3) + ')');
      gl.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 1; ctx.fillStyle = gl; ctx.fillRect(HV.cx - HV.sc * 1.6, gcy - HV.sc * 1.6, HV.sc * 3.2, HV.sc * 3.2);
    }
    // Resplandor del robot
    if (fl > .3) {
      var lcx = FL.x + FL.w / 2, lcy = FL.y + FL.h * .42 + offsetY;
      var lgl = ctx.createRadialGradient(lcx, lcy, 0, lcx, lcy, FL.w * .75);
      lgl.addColorStop(0, 'rgba(79,214,191,' + (.16 * fl).toFixed(3) + ')'); lgl.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 1; ctx.fillStyle = lgl; ctx.fillRect(lcx - FL.w, lcy - FL.w, FL.w * 2, FL.w * 2);
    }
    var color = -1, near = [], versus = s > 2.5 && s < 3.5;
    for (var i = 0; i < P.length; i += count) {
      var p = P[i], a = target(p, k0, time), b = target(p, k1, time);
      var tx = a[0] + (b[0] - a[0]) * f, ty = a[1] + (b[1] - a[1]) * f;
      if (!steps) { p.x = tx; p.y = ty; }
      else {
        var damp = Math.pow(.86, steps);
        p.vx = (p.vx + (tx - p.x) * kSpring * steps) * damp;
        p.vy = (p.vy + (ty - p.y) * kSpring * steps) * damp;
        if (mouse.on) {
          var dx = p.x - mouse.x, dy = p.y - mouse.y, d2 = dx * dx + dy * dy;
          if (d2 < 19600 && d2 > 1) { var d = Math.sqrt(d2), push = (1 - d / 140) * 1.7 * p.z * steps * (1 - .88 * hh) * (1 - .45 * fl); p.vx += dx / d * push; p.vy += dy / d * push; }
        }
        p.x += p.vx * steps; p.y += p.vy * steps - dyScroll * (p.z - .45) * .16 * (1 - hh) * (1 - fl);
      }
      var par = (1 - hh) * (1 - fl);
      var ox = p.x + (mx - W / 2) * (p.z - .8) * .05 * par, oy = p.y + (my - H / 2) * (p.z - .8) * .05 * par + offsetY;
      var quiet = mobile ? .42 : ox < W * .47 ? quietK + (1 - quietK) * clamp((ox - W * .38) / (W * .09)) : 1;
      var alpha = (.26 + p.z * .52) * quiet * base, sz = p.size, c = p.color, hd = null;
      if (hh > .001) {
        hd = p.h[HV.cand]; var kind = hd[3];
        alpha *= 1 + (HA[kind] - 1) * hh;
        sz *= 1 + (HS[kind] - 1) * hh;
        if (kind < 2 || kind === 6) alpha *= 1 + (hd[5] - 1) * hh * 1.15;     // la luz da volumen a la piel
        else if (kind === 3 || kind > 8) alpha *= 1 + (hd[5] - 1) * hh * .5;
        if (hh > .5) c = HCOL[HV.cand][kind];
        if (HV.speak > .02) alpha *= 1 + .35 * HV.speak * Math.sin(time * 9 + p.ph);
      }
      if (fl > .001) {
        if (p.lg) {
          var lc = LCLS[p.lg[2]];
          alpha = alpha * (1 - fl) + lc.a * fl * (.9 + .1 * Math.sin(time * 2.2 + p.ph));
          sz = sz * (1 - fl) + lc.s * fl * (.84 + p.z * .2);
          if (fl > .35) c = 10 + p.lg[2];
        } else alpha *= 1 - .55 * fl;
      }
      ctx.globalAlpha = Math.min(1, Math.max(0, alpha));
      if (versus && !p.t[3][3]) c = p.t[3][2] ? 1 : 0;
      if (c !== color) { color = c; var st = c >= 10 ? LOGOC[c - 10] : pal[c]; ctx.fillStyle = st; ctx.strokeStyle = st; }
      if (p.page && s < 1) {
        var k = 1 - s, w = 18 * p.z * k + 2, h = 24 * p.z * k + 2;
        ctx.save(); ctx.translate(ox, oy); ctx.rotate(Math.sin(time * .3 + p.ph) * .35 * k);
        ctx.lineWidth = 1.2; ctx.strokeRect(-w / 2, -h / 2, w, h);
        for (var l = 0; l < 3; l++) ctx.fillRect(-w * .3, -h * .22 + l * h * .2, w * (l === 2 ? .35 : .6), 1.2);
        ctx.restore();
      } else if (hd && hd[7] < 90 && hh > .5 && fl < .05) {
        // mechones y cejas: trazo corto en la dirección del pelo (gira con la cabeza)
        var an = Math.atan2(-Math.sin(hd[7]) * HV.cp, Math.cos(hd[7]) * HV.cy_), hl = HV.sc * .045 * clamp((hh - .5) * 2.4);
        ctx.lineWidth = (1.1 + p.z * .7) * grow; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(ox - Math.cos(an) * hl, oy - Math.sin(an) * hl); ctx.lineTo(ox + Math.cos(an) * hl, oy + Math.sin(an) * hl); ctx.stroke();
      } else if (sz < 2.1) {
        ctx.fillRect(ox, oy, sz * grow, sz * grow);
      } else {
        ctx.beginPath(); ctx.arc(ox, oy, sz * .62 * grow, 0, 6.2832); ctx.fill();
      }
      if (mouse.on && near.length < 26) { var nx = ox - mouse.x, ny = oy - mouse.y; if (nx * nx + ny * ny < 22500) near.push([ox, oy]); }
    }
    if (mouse.on && near.length) {
      ctx.strokeStyle = pal[0]; ctx.lineWidth = 1;
      near.forEach(function (q) {
        ctx.globalAlpha = Math.max(0, .45 * (1 - Math.hypot(q[0] - mouse.x, q[1] - mouse.y) / 150));
        ctx.beginPath(); ctx.moveTo(mouse.x, mouse.y); ctx.lineTo(q[0], q[1]); ctx.stroke();
      });
    }
    if (tw && hh > .5) {
      ctx.globalCompositeOperation = 'source-over';
      drawTags(tw, time, pal, dark, offsetY, steps, hh);
      ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    }
    if (tw && hh > .5 && steps) {
      // Ondas al hablar
      if (HV.speak > .03) {
        ctx.strokeStyle = pal[HV.cand ? 1 : 0]; ctx.lineWidth = 1.2;
        for (var wv = 0; wv < 2; wv++) {
          var ph = (time * .7 + wv * .5) % 1;
          ctx.globalAlpha = (1 - ph) * .2 * HV.speak * hh;
          ctx.beginPath(); ctx.ellipse(HV.cx, HV.cy - HV.sc * .05, HV.sc * (.95 + ph * .5), HV.sc * (1.12 + ph * .5), 0, 0, 6.2832); ctx.stroke();
        }
      }
      // Haz de puntos desde el pasaje del CV hasta la frente
      if (tw.beam && tw.pass) {
        var tgt = headXY(HV.cand ? .2 : -.2, .55, .7), p0 = [tw.pass.x + 6, tw.pass.y];
        var cx2 = (p0[0] + tgt[0]) / 2, cy2 = Math.min(p0[1], tgt[1]) - 70;
        ctx.fillStyle = pal[3];
        for (var d3 = 0; d3 < 26; d3++) {
          var u = (d3 / 26 + time * .42) % 1, q = 1 - u;
          ctx.globalAlpha = Math.sin(Math.PI * u) * .95 * hh;
          ctx.beginPath();
          ctx.arc(q * q * p0[0] + 2 * q * u * cx2 + u * u * tgt[0], q * q * p0[1] + 2 * q * u * cy2 + u * u * tgt[1], 1.6 + Math.sin(Math.PI * u) * 1.4, 0, 6.2832);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.setLineDash([]); ctx.lineCap = 'butt';
  }

  /* Vista de lienzo: cada sección dibuja quieto su propio estado, a la altura que ocupa en la página. */
  function drawPoster() {
    var top0 = root.getBoundingClientRect().top;
    ctx.clearRect(0, 0, W, cv.height / dpr);
    SECTIONS.forEach(function (id, i) {
      var el = document.getElementById(id);
      if (el) draw(i, 0, 0, el.getBoundingClientRect().top - top0, 2, 0);
    });
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    var dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
    if (poster) return;
    var y = window.scrollY || document.documentElement.scrollTop || 0;
    var dy = Math.max(-60, Math.min(60, y - lastY)); lastY = y;
    if (!still) clock += dt;
    ctx.clearRect(0, 0, W, H);
    draw(stateFromScroll(), clock, still ? 0 : Math.max(.5, Math.min(2, dt * 60)), 0, 1, still ? 0 : dy);
  }

  function start() {
    root = document.querySelector('.lp');
    cv = root && root.querySelector('.vb-field');
    if (!cv) { setTimeout(start, 80); return; }
    if (cv.getAttribute('data-on')) return;
    cv.setAttribute('data-on', '1');
    ctx = cv.getContext('2d');
    try { FONT = getComputedStyle(root).fontFamily || FONT; } catch (e) {}
    try { still = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
    build();
    root.setAttribute('data-field', '1');             // el robot de la imagen cede su lugar a las partículas
    var timer = 0;
    var rebuild = function () { clearTimeout(timer); timer = setTimeout(function () { build(); if (poster) drawPoster(); }, 150); };
    window.addEventListener('resize', rebuild);
    window.addEventListener('pointermove', function (e) { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = e.pointerType !== 'touch'; }, { passive: true });
    document.documentElement.addEventListener('mouseleave', function () { mouse.on = false; });
    // En la vista de lienzo la altura final aparece después de montar: se vuelve a medir y dibujar.
    if (poster) setTimeout(function () { build(); drawPoster(); }, 1200);
    last = performance.now(); lastY = window.scrollY;
    requestAnimationFrame(frame);
  }

  window.VeeBotField = { start: start };
})();
