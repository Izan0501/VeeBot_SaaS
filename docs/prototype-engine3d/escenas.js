/* VeeBot — escenas con guion propio.
   · Digital Twin: una entrevista simulada. El scroll avanza la conversación (y al final se pueden probar otras
     preguntas), marca en cada respuesta las palabras que salen del CV, resalta el pasaje que la respalda y le
     da voz a la cabeza de partículas (que dibuja particles.js a través de window.VeeBotTwin).
   · Pie de página: la marca en puntos reacciona al mouse. */
(function () {
  'use strict';
  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var reduced = false;
  try { reduced = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  /* Estado compartido con particles.js */
  var S = window.VeeBotTwin = { cand: 1, speak: 0, think: 0, beam: 0, pass: null, head: null, tags: [], ghost: '' };

  /* Datos de ejemplo. Cada respuesta se apoya en un pasaje del CV (`src`); `hl` son las palabras que salen de él.
     Una respuesta sin `src` es la que el gemelo no puede afirmar. */
  var DATA = [
    {
      name: 'María González', first: 'María', role: 'Senior Frontend Engineer', file: 'cv_maria_gonzalez.pdf',
      tags: [['React', ['react']], ['TypeScript', ['typescript']], ['Three.js', ['three.js']], ['GraphQL', ['graphql']], ['Nimbus', ['nimbus', 'frontend lead']], ['Visor 3D', ['visor de producto']], ['Open source', ['open source']], ['Inglés C1', ['c1']]],
      pass: [
        ['Frontend Lead · Nimbus', '2021–2024', 'React, TypeScript, Three.js y GraphQL en el equipo de visualización.'],
        ['Visor 3D de producto', '', 'Más de 3 millones de usuarios activos. Colaboradora de proyectos open source.'],
        ['Educación e idiomas', '', 'Ingeniería en Sistemas · Inglés C1']
      ],
      qa: [
        { q: '¿Con qué tecnologías trabajaste en tu último puesto?', a: 'Principalmente React y TypeScript, con Three.js para visualización y GraphQL en la capa de datos. Fue en Nimbus, entre 2021 y 2024.', src: 0, hl: ['React', 'TypeScript', 'Three.js', 'GraphQL', 'Nimbus', '2021', '2024'] },
        { q: '¿Qué resultado concreto destacarías?', a: 'Construí un visor de producto que hoy usan más de 3 millones de personas, y sigo colaborando en proyectos open source.', src: 1, hl: ['visor de producto', '3 millones', 'open source'] },
        { q: '¿Lideraste un equipo?', a: 'En mi CV no figura experiencia liderando equipos, así que no puedo afirmarlo.', src: -1, hl: [], gh: 'Liderazgo de equipos' }
      ],
      extra: [
        { q: '¿Cuánto tiempo estuviste en Nimbus?', a: 'Desde 2021 hasta 2024, como Frontend Lead del equipo de visualización.', src: 0, hl: ['2021', '2024', 'Frontend Lead'] },
        { q: '¿Dónde estudiaste?', a: 'Estudié Ingeniería en Sistemas y mi nivel de inglés es C1.', src: 2, hl: ['Ingeniería en Sistemas', 'C1'] },
        { q: '¿Hablas francés?', a: 'En mi CV no figura el francés, así que no puedo afirmarlo.', src: -1, hl: [], gh: 'Francés' }
      ]
    },
    {
      name: 'Carlos Reyes', first: 'Carlos', role: 'Full Stack Developer', file: 'cv_carlos_reyes.pdf',
      tags: [['Node.js', ['node.js']], ['React', ['react']], ['AWS', ['aws']], ['Docker', ['docker']], ['500 mil usuarios', ['500 mil usuarios']], ['Costos −40 %', ['40 %']], ['Equipo de 8', ['equipo de 8']], ['Inglés B2', ['b2']]],
      pass: [
        ['Full Stack Developer · Orbita', '2020–2024', 'Node.js, React, AWS y Docker en una plataforma de pagos.'],
        ['Infraestructura para 500 mil usuarios diarios', '', 'Líder de un equipo de 8 personas. Costos de nube reducidos un 40 %.'],
        ['Educación e idiomas', '', 'Ingeniería Informática · Inglés B2']
      ],
      qa: [
        { q: '¿Con qué tecnologías trabajaste en tu último puesto?', a: 'Sobre todo Node.js y React, desplegados en AWS con Docker. Fue en Orbita, entre 2020 y 2024.', src: 0, hl: ['Node.js', 'React', 'AWS', 'Docker', 'Orbita', '2020', '2024'] },
        { q: '¿Qué resultado concreto destacarías?', a: 'Diseñé la infraestructura que hoy soporta 500 mil usuarios diarios y reduje los costos de nube un 40 %.', src: 1, hl: ['500 mil usuarios diarios', '40 %'] },
        { q: '¿Trabajaste con Kubernetes?', a: 'En mi CV no figura Kubernetes, así que no puedo afirmarlo.', src: -1, hl: [], gh: 'Kubernetes' }
      ],
      extra: [
        { q: '¿Qué tamaño tenía tu equipo?', a: 'Lideré un equipo de 8 personas.', src: 1, hl: ['equipo de 8 personas'] },
        { q: '¿Qué tipo de plataforma era?', a: 'Era una plataforma de pagos, en Orbita.', src: 0, hl: ['plataforma de pagos', 'Orbita'] },
        { q: '¿Hablas inglés?', a: 'Sí, mi nivel de inglés es B2.', src: 2, hl: ['B2'] }
      ]
    }
  ];
  /* Tramos del recorrido (0–1): cuándo aparece cada pregunta y cuándo se escribe cada respuesta; luego, las preguntas para probar. */
  var STEPS = [{ q: .08, a: [.13, .28] }, { q: .34, a: [.39, .53] }, { q: .6, a: [.65, .78] }];
  var ASK_AT = .88, TYPE_CPS = 52;

  var root, st, pin, chat, head, qEls, aEls, tEls, sEls, labels, initials, passes, chips, asks, names, files, extraBox;
  var last = {}, extra = null, extraCur = null, used = {};

  var esc = function (s) { return s.replace(/[&<>]/g, function (c) { return c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'; }); };
  /* Texto escrito hasta `n` caracteres, con las palabras que salen del CV marcadas. */
  function body(text, n, hl, cite) {
    var s = esc(text.slice(0, n));
    hl.forEach(function (t) { s = s.split(esc(t)).join('<mark>' + esc(t) + '</mark>'); });
    return s + (n >= text.length && cite ? '<sup class="gm-cite">' + cite + '</sup>' : '');
  }
  var srcHtml = function (d, qa) { return qa.src >= 0 ? '<b>' + (qa.src + 1) + '</b>' + esc(d.pass[qa.src][0]) : 'Sin respaldo en el CV · no se afirma'; };

  function fill(c) {
    var d = DATA[c];
    names.forEach(function (n) { n.textContent = d.name; });
    files.forEach(function (n) { n.textContent = d.file; });
    labels.forEach(function (n) { n.textContent = d.first + ' · simulación'; });
    initials.forEach(function (n) { n.textContent = d.first.charAt(0); });
    passes.forEach(function (el, i) {
      var p = d.pass[i];
      el.innerHTML = '';
      var n = document.createElement('i'); n.className = 'gm-n'; n.textContent = String(i + 1); el.appendChild(n);
      var b = document.createElement('b'); b.textContent = p[0]; el.appendChild(b);
      if (p[1]) { var s = document.createElement('small'); s.textContent = p[1]; el.appendChild(s); }
      var t = document.createElement('span'); t.textContent = p[2]; el.appendChild(t);
    });
    qEls.forEach(function (el, i) { el.textContent = d.qa[i].q; });
    sEls.forEach(function (el, i) { el.innerHTML = srcHtml(d, d.qa[i]); el.setAttribute('data-none', String(d.qa[i].src < 0)); });
    aEls.forEach(function (el, i) { el.setAttribute('data-none', String(d.qa[i].src < 0)); });
    chips.forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-c') === c)); });
    asks.forEach(function (b, i) { b.textContent = d.extra[i].q; b.disabled = false; });
    extraBox.innerHTML = ''; extra = null; extraCur = null; used = {};
    st.setAttribute('data-cand', String(c));
    S.tags = d.tags.map(function (t) { return { t: t[0], k: t[1], on: false }; });
    S.ghost = '';
    last = {};
  }

  function setCand(c) { if (c === S.cand) return; S.cand = c; fill(c); }

  /* Pregunta de la tanda "pruébalo tú": la pregunta aparece y, un instante después, se escribe la respuesta. */
  function ask(i) {
    if ((extra && !extra.done) || used[S.cand + ':' + i]) return;
    var d = DATA[S.cand], qa = d.extra[i];
    used[S.cand + ':' + i] = true;
    asks[i].disabled = true;
    var q = document.createElement('div'); q.className = 'gm-m q'; q.setAttribute('data-on', 'true');
    q.innerHTML = '<small>Tú</small><p></p>'; q.lastChild.textContent = qa.q;
    var a = document.createElement('div'); a.className = 'gm-m a'; a.setAttribute('data-on', 'true'); a.setAttribute('data-none', String(qa.src < 0)); a.setAttribute('data-think', 'true');
    a.innerHTML = '<small></small><p class="gm-t"></p><span class="gm-src" data-on="false"></span>';
    a.firstChild.textContent = d.first + ' · simulación';
    a.lastChild.innerHTML = srcHtml(d, qa);
    extraBox.appendChild(q); extraBox.appendChild(a);
    extra = { qa: qa, a: a, t: a.querySelector('.gm-t'), s: a.querySelector('.gm-src'), t0: performance.now(), shown: false, done: false, n: -1 };
    extraCur = qa;
    if (reduced) tick(performance.now() + 5000);
  }

  function progress() {
    if (reduced || root.hasAttribute('data-poster')) return 1;
    var r = pin.getBoundingClientRect(), span = r.height - window.innerHeight;
    return span > 40 ? clamp(-r.top / span) : 1;
  }

  function update() { tick(performance.now()); }

  function tick(now) {
    var p = progress(), d = DATA[S.cand], typing = false, thinking = false, curIdx = -1, curN = 0;
    for (var i = 0; i < 3; i++) {
      var s = STEPS[i], qa = d.qa[i];
      var qOn = p >= s.q, aOn = p >= s.a[0];
      var n = Math.round(clamp((p - s.a[0]) / (s.a[1] - s.a[0])) * qa.a.length);
      var live = aOn && n < qa.a.length;
      if (qOn && !aOn) thinking = true;
      if (live) typing = true;
      if (aOn) { curIdx = i; curN = n; }
      var key = (qOn ? 1 : 0) + ':' + (aOn ? 1 : 0) + ':' + n;
      if (last[i] !== key) {
        last[i] = key;
        qEls[i].parentNode.setAttribute('data-on', String(qOn));
        aEls[i].setAttribute('data-on', String(aOn));
        aEls[i].setAttribute('data-think', String(qOn && !aOn));
        aEls[i].setAttribute('data-typing', String(live));
        tEls[i].innerHTML = body(qa.a, n, qa.hl, qa.src >= 0 ? String(qa.src + 1) : '');
        sEls[i].setAttribute('data-on', String(n > qa.a.length * .55));
      }
    }

    // Preguntas para probar: solo después de la conversación guiada. Si se vuelve atrás, se limpian.
    var askOn = p >= ASK_AT;
    if (chat.getAttribute('data-ask') !== String(askOn)) chat.setAttribute('data-ask', String(askOn));
    if (!askOn && (extra || extraCur)) { extraBox.innerHTML = ''; extra = null; extraCur = null; used = {}; asks.forEach(function (b) { b.disabled = false; }); }

    var extraTyping = false;
    if (extra && !extra.done) {
      var e = now - extra.t0;
      if (e < 700 && !reduced) thinking = true;
      if (!extra.shown && (e >= 700 || reduced)) { extra.shown = true; extra.a.setAttribute('data-think', 'false'); }
      var len = extra.qa.a.length;
      var m = extra.shown ? (reduced ? len : Math.min(len, Math.floor((e - 700) / 1000 * TYPE_CPS))) : 0;
      if (m !== extra.n) {
        extra.n = m;
        extra.t.innerHTML = body(extra.qa.a, m, extra.qa.hl, extra.qa.src >= 0 ? String(extra.qa.src + 1) : '');
        extra.s.setAttribute('data-on', String(m > len * .55));
        extra.a.setAttribute('data-typing', String(m < len));
      }
      if (extra.shown && m >= len) { extra.done = true; extra.a.setAttribute('data-typing', 'false'); }
      else if (extra.shown) extraTyping = true;
    }

    // Pasaje resaltado: el que respalda la última respuesta (ninguno si la última no tiene respaldo).
    var cur = extraCur || (curIdx >= 0 ? d.qa[curIdx] : null);
    var curText = cur ? cur.a.slice(0, Math.max(0, extraCur ? (extra ? extra.n : 0) : curN)).toLowerCase() : '';
    var hold = cur && cur.src >= 0 ? cur.src : -1;
    var isTyping = typing || extraTyping;
    passes.forEach(function (el, k) {
      var v = k === hold ? 'true' : 'false';
      if (el.getAttribute('data-on') !== v) el.setAttribute('data-on', v);
    });
    var step = p < STEPS[0].q ? 0 : p < STEPS[1].q ? 1 : p < STEPS[2].q ? 2 : 3;
    if (st.getAttribute('data-step') !== String(step)) st.setAttribute('data-step', String(step));

    // Las etiquetas del CV se encienden cuando la palabra aparece en la respuesta; lo que no figura se muestra aparte.
    S.tags.forEach(function (t) { t.on = curText !== '' && t.k.some(function (k) { return curText.indexOf(k) >= 0; }); });
    S.ghost = cur && cur.src < 0 && curText.length > 6 ? cur.gh : '';
    S.speak = isTyping && !reduced ? 1 : 0;
    S.think = thinking && !reduced ? 1 : 0;
    S.beam = isTyping && hold >= 0 && !reduced ? 1 : 0;
    var pr = hold >= 0 ? passes[hold].getBoundingClientRect() : null;
    S.pass = pr && pr.width > 4 ? { x: pr.right, y: pr.top + pr.height / 2, h: pr.height } : null;   // en pantallas angostas el CV está oculto
    var hr = head.getBoundingClientRect();
    S.head = { x: hr.left, y: hr.top, w: hr.width, h: hr.height };
  }

  /* Pie: foco de luz sobre la marca en puntos. */
  function footer() {
    var ft = root.querySelector('.ft'), word = root.querySelector('.ft-word');
    if (!ft || !word) return;
    ft.addEventListener('pointermove', function (e) {
      var r = word.getBoundingClientRect();
      word.style.setProperty('--mx', (e.clientX - r.left).toFixed(0) + 'px');
      word.style.setProperty('--my', (e.clientY - r.top).toFixed(0) + 'px');
      word.setAttribute('data-on', 'true');
    });
    ft.addEventListener('pointerleave', function () { word.setAttribute('data-on', 'false'); });
  }

  function start() {
    root = document.querySelector('.lp');
    st = root && root.querySelector('.gm-st');
    if (!st) { setTimeout(start, 80); return; }
    if (st.getAttribute('data-ready')) return;
    st.setAttribute('data-ready', '1');
    pin = root.querySelector('.gm-pin'); head = root.querySelector('.gm-c'); chat = root.querySelector('.gm-chat');
    qEls = [].slice.call(root.querySelectorAll('.gm-m.q p'));
    aEls = [].slice.call(root.querySelectorAll('.gm-msgs > .gm-m.a'));
    tEls = [].slice.call(root.querySelectorAll('.gm-msgs > .gm-m.a .gm-t'));
    sEls = [].slice.call(root.querySelectorAll('.gm-msgs > .gm-m.a .gm-src'));
    labels = [].slice.call(root.querySelectorAll('.gm-msgs > .gm-m.a [data-gm=label]'));
    initials = [].slice.call(root.querySelectorAll('[data-gm=initial]'));
    extraBox = root.querySelector('.gm-extra');
    passes = [].slice.call(root.querySelectorAll('.gm-pass'));
    chips = [].slice.call(root.querySelectorAll('.gm-cand'));
    asks = [].slice.call(root.querySelectorAll('.gm-askb'));
    names = [].slice.call(root.querySelectorAll('[data-gm=name]'));
    files = [].slice.call(root.querySelectorAll('[data-gm=file]'));
    chips.forEach(function (b) { b.addEventListener('click', function () { setCand(+b.getAttribute('data-c')); }); });
    asks.forEach(function (b, i) { b.addEventListener('click', function () { ask(i); }); });
    fill(S.cand);
    footer();
    var loop = function () { requestAnimationFrame(loop); if (!document.hidden) update(); };
    requestAnimationFrame(loop);
  }

  window.VeeBotScenes = { start: start };
})();
