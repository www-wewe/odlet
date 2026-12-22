(function () {
  'use strict';

  /* ------------------------------------------------------------------
     Settings. The destination is kept out of plain text so a glance at
     the source or a link preview does not spoil the surprise.
     ------------------------------------------------------------------ */
  function dec(s) {
    var b = atob(s), u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return new TextDecoder().decode(u);
  }
  var SECRET = JSON.parse(dec('eyJkZXN0IjogIkxPTkTDnU4iLCAibm9tIjogIkxvbmTDvW4iLCAiZ2VuIjogIkxvbmTDvW5hIiwgInRpdGxlIjogIkppxZnDrSwgbGV0w63FoSBzwqBWZXJ1bmtvdSBkbyBMb25kw71uYS4iLCAibGFuZGVkIjogIsOBbm8sIDxzdHJvbmc+ZG8gTG9uZMO9bmE8L3N0cm9uZz4sIHMmbmJzcDtWZXJ1bmtvdSBhIHYgemltZSAyMDI3LiBMZXRlbmt5IHRpIG5hZGVsaWwgSmXFvmnFoWtvLiBLw71tIHNpIHZ5YmVyaWXFoSB0ZXJtw61uLCDEjWFrw6EgxaVhIGXFoXRlIHBvc2xlZG7DoSBrb250cm9sYTogcMOhciBvdMOhem9rIG8gdHZvamVqIHNwb2x1Y2VzdHVqw7pjZWouIiwgImxlYWQiOiAiS29udHJvbG91IHNpIHByZcWhaWVsLiBMZXRlbmt5IGRvIDxzdHJvbmc+TG9uZMO9bmE8L3N0cm9uZz4gdGkgbmFkZWxpbCBKZcW+acWha28gYSB0ZXJtw61uIHZ5YmVyw6HFoSB0eTogenZvxL4gamVkZW4geiBsZXRvdiBhIHBvxaFsaSBKZcW+acWha292aSByZXplcnbDoWNpdS4iLCAib2siOiBbImxvbmR5biIsICJsb25kb24iXSwgImdpdmV1cCI6ICJEbyBMb25kw71uYSEgTmV2YWTDrSwgYWogdGFrIHNpIHRvIHp2bMOhZG9sLiIsICJyaWdodCI6ICLDgW5vLCBkbyBMb25kw71uYSEifQ=='));
  var TO = ['lenkova.veronika99', 'gmail.com'].join('@');
  var STORE_KEY = 'odlet-v2';
  var Q = location.search;
  var TEST = /[?&]test\b/.test(Q);
  var RESET = /[?&]reset\b/.test(Q);
  var NOGAME = TEST && /[?&]nogame\b/.test(Q);
  var AUTOTEST = TEST && /[?&]autotest\b/.test(Q);
  var TS = TEST ? parseFloat((Q.match(/[?&]ts=([\d.]+)/) || [])[1]) || 1 : 1;

  var REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var FINE = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  var DRUM = 'ABCDEFGHIJKLMNOPRSTUVZ0123456789';
  var HALF = 46; // ms per half of one flap fall

  var root = document.documentElement;
  var $ = function (s) { return document.querySelector(s); };
  var title = $('#title');
  var startBtn = $('#start');
  var task = $('#task');
  var qEl = $('#q');
  var subEl = $('#q-sub');
  var area = $('#answer-area');
  var hintBtn = $('#hint-btn');
  var feedback = $('#feedback');
  var nextBtn = $('#next');
  var routeSr = $('#route-sr');
  var finaleLead = $('#finale-lead');
  var landedSec = $('#landed');
  var landedLead = $('#landed-lead');
  var toQuiz = $('#to-quiz');
  var dotsLabel = $('#dots-label');
  var dotsList = $('.progress');

  var form = document.getElementById('ticket-form');
  var flights = Array.prototype.slice.call(form.querySelectorAll('.flight'));
  var radios = flights.map(function (f) { return f.querySelector('input[name="termin"]'); });
  var note = document.getElementById('note');
  var hint = document.getElementById('hint');
  var chosenDates = Array.prototype.slice.call(document.querySelectorAll('[data-chosen-date]'));
  var chosenDetails = Array.prototype.slice.call(document.querySelectorAll('[data-chosen-detail]'));
  var mailAgain = document.getElementById('mail-again');
  var mailTo = document.getElementById('mail-to');
  var copyBtn = document.getElementById('copy');
  var doneBtn = document.getElementById('sent-done');
  var changeBtns = Array.prototype.slice.call(document.querySelectorAll('.change'));
  var mailingHeading = document.querySelector('.mailing h2');
  var doneHeading = document.querySelector('.done h2');

  /* ------------------------------------------------------------------
     Split-flap engine
     ------------------------------------------------------------------ */
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function part(cls) {
    var outer = document.createElement('span');
    outer.className = cls;
    var inner = document.createElement('span');
    outer.appendChild(inner);
    return { el: outer, t: inner };
  }

  function makeCell(ch) {
    var rootEl = document.createElement('span');
    rootEl.className = 'cell';
    var top = part('half top'), bot = part('half bot');
    var lt = part('leaf top'), lb = part('leaf bot');
    rootEl.appendChild(top.el); rootEl.appendChild(bot.el);
    rootEl.appendChild(lt.el); rootEl.appendChild(lb.el);
    var c = { el: rootEl, top: top, bot: bot, lt: lt, lb: lb, ch: ch, chain: Promise.resolve(), token: 0, anims: [] };
    setAll(c, ch);
    return c;
  }

  function setAll(c, ch) {
    for (var i = 0; i < c.anims.length; i++) { try { c.anims[i].cancel(); } catch (e) {} }
    c.anims = [];
    c.top.t.textContent = ch; c.bot.t.textContent = ch;
    c.lt.t.textContent = ch; c.lb.t.textContent = ch;
    c.lb.el.style.transform = '';
    c.el.classList.toggle('is-q', ch === '?');
    c.ch = ch;
  }

  function randChar(c) {
    var ch;
    do { ch = DRUM.charAt(Math.floor(Math.random() * DRUM.length)); } while (ch === c.ch);
    return ch;
  }

  function flipOnce(c, next) {
    var prev = c.ch;
    if (prev === next) return Promise.resolve();
    if (REDUCED || typeof c.lt.el.animate !== 'function') { setAll(c, next); return Promise.resolve(); }
    c.top.t.textContent = next;
    c.lt.t.textContent = prev;
    c.lb.t.textContent = next;
    c.lb.el.style.transform = 'rotateX(90deg)';
    var fall = c.lt.el.animate(
      [{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(-90deg)' }],
      { duration: HALF, easing: 'cubic-bezier(0.55, 0, 1, 0.45)', fill: 'forwards' }
    );
    c.anims.push(fall);
    return fall.finished.then(function () {
      var land = c.lb.el.animate(
        [{ transform: 'rotateX(90deg)' }, { transform: 'rotateX(0deg)' }],
        { duration: HALF * 1.25, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.25)', fill: 'forwards' }
      );
      c.anims.push(land);
      return land.finished;
    }).then(function () { setAll(c, next); }, function () { setAll(c, next); });
  }

  function settle(c, target, steps, delay) {
    var token = ++c.token;
    if (REDUCED) { c.chain = c.chain.then(function () { if (c.token === token) setAll(c, target); }); return c.chain; }
    var p = c.chain.then(function () { if (c.token === token && delay) return wait(delay); });
    for (var i = 0; i < steps; i++) {
      p = p.then(function () { if (c.token === token) return flipOnce(c, randChar(c)); });
    }
    p = p.then(function () { if (c.token === token) return flipOnce(c, target); });
    c.chain = p.catch(function () { setAll(c, target); });
    return c.chain;
  }

  function cellsOf(node) { return node._cells; }

  function build(node, initial) {
    var n = parseInt(getComputedStyle(node).getPropertyValue('--n'), 10) || node.textContent.length;
    var text = pad(node.textContent, n);
    node.textContent = '';
    node._cells = [];
    node._text = text;
    for (var i = 0; i < n; i++) {
      var c = makeCell(initial != null ? initial.charAt(i) || ' ' : text.charAt(i));
      node.appendChild(c.el);
      node._cells.push(c);
    }
    return text;
  }

  function pad(s, n) {
    s = (s || '').toUpperCase();
    while (s.length < n) s += ' ';
    return s.slice(0, n);
  }

  // opts: { base, stagger, min, max, force }
  function show(node, text, opts) {
    opts = opts || {};
    var cells = cellsOf(node);
    text = pad(text, cells.length);
    node._text = text;
    var jobs = [];
    for (var i = 0; i < cells.length; i++) {
      var ch = text.charAt(i);
      // Same letter already showing: still cancel any flip still heading elsewhere.
      if (cells[i].ch === ch && !opts.force) { jobs.push(settle(cells[i], ch, 0, 0)); continue; }
      var min = opts.min == null ? 2 : opts.min, max = opts.max == null ? 5 : opts.max;
      var steps = min + Math.floor(Math.random() * (max - min + 1));
      jobs.push(settle(cells[i], ch, steps, (opts.base || 0) + i * (opts.stagger == null ? 30 : opts.stagger)));
    }
    return Promise.all(jobs);
  }

  function spin(node) {
    if (REDUCED) { show(node, '--------'); return; }
    node._spinning = true;
    cellsOf(node).forEach(function (c, i) {
      var token = ++c.token;
      function loop() {
        if (!node._spinning || c.token !== token) return;
        c.chain = c.chain.then(function () {
          if (node._spinning && c.token === token) return flipOnce(c, randChar(c));
        }).then(function () { setTimeout(loop, 30 + Math.random() * 90); });
      }
      setTimeout(loop, i * 40);
    });
  }

  function stopSpin(node) { node._spinning = false; }


  /* ------------------------------------------------------------------
     Boards
     ------------------------------------------------------------------ */
  var fromF = $('.flaps.from');
  var destF = $('.flaps.dest');
  var stateF = $('.state-flaps');
  build(fromF);
  build(destF);
  build(stateF);

  var dateFlaps = flights.map(function (f) { return f.querySelector('.date'); });
  var statusFlaps = flights.map(function (f) { return f.querySelector('.status'); });
  var dateTexts = dateFlaps.map(function (node) { return build(node, '??.??-??.??'); });
  statusFlaps.forEach(function (node) { build(node); });

  var clock = document.querySelector('.clock');
  function now() {
    var d = new Date();
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  build(clock, REDUCED ? null : '');
  show(clock, now(), { base: 200, stagger: 60, min: 2, max: 4 });
  setInterval(function () {
    if (clock._text !== now()) show(clock, now(), { min: 0, max: 0, stagger: 0 });
  }, 1000);

  /* ------------------------------------------------------------------
     The destination arrives in the wrong order: every letter lands in
     a slot that is not its own, and only the final answer sorts them.
     ------------------------------------------------------------------ */
  var DEST = SECRET.dest;
  var N = DEST.length;
  var perm, order; // perm[slot] = index of the letter shown there; order = slots in reveal order

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function nothingInPlace(p) {
    for (var s = 0; s < N; s++) if (DEST.charAt(p[s]) === DEST.charAt(s)) return false;
    return true;
  }

  function isPerm(a) {
    if (!Array.isArray(a) || a.length !== N) return false;
    var seen = {};
    for (var i = 0; i < N; i++) {
      if (typeof a[i] !== 'number' || a[i] < 0 || a[i] >= N || seen[a[i]]) return false;
      seen[a[i]] = 1;
    }
    return true;
  }

  function makeScramble() {
    var p = null;
    for (var t = 0; t < 500; t++) {
      var c = shuffle([0, 1, 2, 3, 4, 5].slice(0, N));
      if (nothingInPlace(c)) { p = c; break; }
    }
    if (!p) p = [2, 3, 4, 5, 1, 0];
    var first = p.indexOf(0); // the first letter of the name comes last
    var o = [];
    for (var s = 0; s < N; s++) if (s !== first) o.push(s);
    shuffle(o).push(first);
    return { perm: p, order: o };
  }

  function destText(n) {
    var chars = '??????'.split('');
    for (var i = 0; i < Math.min(n, N - 1); i++) chars[order[i]] = DEST.charAt(perm[order[i]]);
    return chars.join('');
  }

  function scrambled() {
    return perm.map(function (i) { return DEST.charAt(i); }).join('');
  }

  // Each tile lifts out of the board, slides to its own slot and drops in.
  function assemble() {
    var cells = cellsOf(destF).slice();
    if (REDUCED || typeof cells[0].el.animate !== 'function') {
      return show(destF, DEST, { min: 0, max: 1, stagger: 40, force: true });
    }
    var pitch = cells[1].el.getBoundingClientRect().left - cells[0].el.getBoundingClientRect().left;
    var h = cells[0].el.offsetHeight;
    var anims = cells.map(function (c, s) {
      var dx = (perm[s] - s) * pitch;
      var lift = (dx > 0 ? -1 : 1) * 0.7 * h;
      c.el.classList.add('is-flying');
      return c.el.animate([
        { transform: 'translate(0, 0)' },
        { transform: 'translate(0, ' + lift + 'px) scale(1.08)', offset: 0.24 },
        { transform: 'translate(' + dx + 'px, ' + lift + 'px) scale(1.08)', offset: 0.76 },
        { transform: 'translate(' + dx + 'px, 0)' }
      ], { duration: 1400, delay: s * 80, easing: 'cubic-bezier(0.65, 0, 0.35, 1)', fill: 'forwards' });
    });
    return Promise.all(anims.map(function (a) { return a.finished; })).then(function () {
      var next = [];
      cells.forEach(function (c, s) { next[perm[s]] = c; });
      next.forEach(function (c) { destF.appendChild(c.el); });
      destF._cells = next;
      destF._text = DEST;
      anims.forEach(function (a) { a.cancel(); });
      cells.forEach(function (c) { c.el.classList.remove('is-flying'); });
    });
  }

  /* ------------------------------------------------------------------
     The airport: six steps, each one uncovers one more letter.
     ------------------------------------------------------------------ */
  function norm(s) {
    return (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  }

  var STEPS = [
    {
      status: 'ODBAVENIE', next: 'Ďalej: kontrola',
      q: 'Čo si nesmieš zabudnúť doma?',
      sub: 'Pri odbavení to od teba budú chcieť vidieť.',
      type: 'choice',
      options: [
        { text: 'Občiansky preukaz', say: 'Ten by tam, kam letíš, nestačil.' },
        { text: 'Cestovný pas', ok: true, say: 'Áno, pas. S občianskym by si tam neprešiel. Na tabuli sa objavilo prvé písmeno cieľa.' },
        { text: 'Vodičský preukaz', say: 'Šoférovať tam nebudeš. Aj tak sa tam jazdí vľavo.' },
        { text: 'Kartičku poistenca', say: 'Hodí sa, ale bez toho dôležitejšieho ťa ďalej nepustia.' }
      ]
    },
    {
      status: 'KONTROLA', next: 'Ďalej: pasy',
      q: 'Čo ti na bezpečnostnej kontrole zoberú?',
      sub: 'So sebou máš len príručnú batožinu.',
      type: 'choice',
      options: [
        { text: 'Zubnú pastu (75 ml)', say: 'Tá prejde, limit pre tekutiny je 100 ml.' },
        { text: 'Nabíjačku', say: 'Nabíjačka môže ísť s tebou na palubu.' },
        { text: 'Pollitrovú fľašu vody', ok: true, say: 'Áno, tekutiny nad 100 ml zostanú na kontrole. Na tabuli pribudlo ďalšie písmeno.' },
        { text: 'Knihu', say: 'Knihu si môžeš čítať celý let.' }
      ]
    },
    {
      status: 'PASY', next: 'Ďalej: duty free',
      q: 'Akou menou tam budeš platiť?',
      sub: 'Pri pasovej kontrole ti Ježiško prezradí jedno: cieľ nie je v Európskej únii ani v Schengene.',
      type: 'choice',
      options: [
        { text: 'Frankom', say: 'Švajčiarsko je v Schengene, tam by ste cez pasovú kontrolu nešli.' },
        { text: 'Zlotým', say: 'Poľsko je v únii aj v Schengene.' },
        { text: 'Librou', ok: true, say: 'Správne, librami. Cieľ sa pomaly ukazuje.' },
        { text: 'Forintom', say: 'Maďarsko je v únii aj v Schengene.' }
      ]
    },
    {
      status: 'DUTY FREE', next: 'Ďalej: brána',
      q: 'Čo sa tam tradične pije o piatej poobede?',
      sub: 'V duty free si s Verunkou kúpite niečo na cestu. Napíš odpoveď.',
      type: 'text', placeholder: 'Tvoja odpoveď',
      hint: 'Pije sa horúci, často s mliekom.',
      check: function (n) { return n.indexOf('caj') > -1 || n.indexOf('tea') > -1; },
      wrong: function (n) {
        if (n.indexOf('pivo') > -1) return 'Pivo by bolo fajn, ale o piatej tam pijú niečo iné.';
        if (/kav|kaf|coffee/.test(n)) return 'Kávu tam majú tiež, ale o piatej nie.';
        return 'To nie. Skús to ešte raz.';
      },
      right: 'Čaj o piatej, presne tak. Ďalšie písmeno je na tabuli.',
      giveup: 'Je to čaj. Nevadí, letisko ťa pustí ďalej.'
    },
    {
      status: 'BRÁNA', next: 'Na palubu',
      q: 'Nastav si hodinky na miestny čas.',
      sub: 'U nás je práve 10:00. Cieľ žije podľa greenwichského času, ktorý je v zime o hodinu za nami.',
      type: 'watch', start: 10, target: 9,
      right: 'Sedí, v cieli bude 9:00. Na tabuli chýba už len jedno písmeno.'
    },
    {
      status: 'NA PALUBU',
      q: 'Tak kam s Verunkou letíš?',
      sub: 'Tabuľa ti už skoro všetko prezradila. Napíš cieľ.',
      type: 'text', placeholder: 'Cieľ cesty',
      hint: 'Je to hlavné mesto a chýba mu prvé písmeno. Písmená na tabuli ale nemusia byť na svojom mieste.',
      check: function (n) {
        return SECRET.ok.some(function (a) { return n.indexOf(a) > -1; }) || n === 'lon';
      },
      wrong: function () { return 'To nie je ono. Pozri sa na tabuľu ešte raz.'; },
      right: SECRET.right,
      giveup: SECRET.giveup
    }
  ];

  /* ------------------------------------------------------------------
     The last check before boarding: questions about Veronika.
     ------------------------------------------------------------------ */
  var QUIZ = [
    {
      status: 'O VERONIKE', next: 'Ďalšia otázka',
      q: 'Kedy sa narodila Veronika Lenková?',
      sub: 'Bezpečnostná kontrola spolucestujúcej. Odpovedáš za ňu.',
      type: 'choice',
      options: [
        { text: '9. 9. 1999', say: 'O rok vedľa. Toto nech radšej nepočuje.' },
        { text: '9. 9. 2000', ok: true, say: 'Áno, 9. 9. 2000. Toto si si zapamätal.' },
        { text: '19. 9. 2000', say: 'O desať dní vedľa. Skús to ešte raz.' },
        { text: '9. 6. 2000', say: 'Deň sedí, mesiac nie.' }
      ]
    },
    {
      status: 'O VERONIKE', next: 'Ďalšia otázka',
      q: 'Aké má znamenie?',
      sub: 'Podľa dátumu, ktorý už poznáš.',
      type: 'choice',
      options: [
        { text: 'Lev', say: 'Lev končí v auguste.' },
        { text: 'Váhy', say: 'Váhy začínajú až koncom septembra.' },
        { text: 'Panna', ok: true, say: 'Panna, presne tak.' },
        { text: 'Škorpión', say: 'Škorpión je až v októbri.' }
      ]
    },
    {
      status: 'O VERONIKE', next: 'Ďalšia otázka',
      q: 'Kedy má Verunka meniny?',
      sub: 'Meniny, nie narodeniny.',
      type: 'choice',
      options: [
        { text: '7. 2.', say: 'To sú meniny českej Veroniky. Verunka je ale slovenská Veronika!' },
        { text: '9. 9.', say: 'To sú narodeniny. Meniny sú inokedy.' },
        { text: '4. 2.', ok: true, say: 'Áno, 4. februára. Presne podľa slovenského kalendára.' },
        { text: '14. 2.', say: 'To je Valentín. Oslavuje sa tiež, ale meniny to nie sú.' }
      ]
    },
    {
      status: 'O VERONIKE', next: 'Posledná otázka',
      q: 'Kam by s tebou Verunka rada išla?',
      sub: 'Jedno z týchto miest je správne.',
      type: 'choice',
      options: [
        { text: 'Do kina', say: 'Do kina chodíte bežne. Hľadá sa niečo väčšie.' },
        { text: 'Do cirkusu', say: 'Cirkus nie. Skús niečo so spevom.' },
        { text: 'Na kabaret', say: 'Blízko, ale nie. Viac spevu, menej kabaretu.' },
        { text: 'Na muzikál', ok: true, say: 'Áno, na muzikál!' }
      ]
    },
    {
      status: 'NÁSTUP?', next: 'Vybrať termín letu',
      q: 'Pôjdeš tam s ňou?',
      sub: 'Na muzikál. Dobre si to rozmysli, od tejto odpovede závisí nástup.',
      type: 'yesno',
      right: 'Správna odpoveď. Na muzikál pôjdete spolu a nástup je voľný.',
      refuse: [
        'Nesprávna odpoveď. S takouto ťa na palubu nepustím.',
        'Stále nie. Skús to znova, tentoraz správne.',
        'Brána zostáva zatvorená. Tlačidlo Nie nikam nevedie.',
        'Naozaj nikam. Áno je hneď vedľa a stále rastie.'
      ]
    }
  ];

  var solved = 0;
  var quizSolved = 0;
  var flow = 'task';
  var current = -1;
  var tries = 0;

  function listOf(kind) { return kind === 'quiz' ? QUIZ : STEPS; }
  function doneOf(kind) { return kind === 'quiz' ? quizSolved : solved; }
  function stage() { return root.getAttribute('data-stage'); }
  function setStage(s) { root.setAttribute('data-stage', s); }
  function checking() { var s = stage(); return s === 'landed' || s === 'quiz' || s === 'reveal'; }

  function routeText() {
    var lit = solved >= STEPS.length;
    var d = destText(solved).split('').map(function (c) { return c === '?' ? 'neznáme písmeno' : c; }).join(', ');
    routeSr.textContent = 'Odlet: Brno. Cieľ: ' + (lit ? SECRET.nom : d) + '. ' +
      (checking() ? 'Kontrola: ' + quizSolved + ' zo ' + QUIZ.length : 'Splnené úlohy: ' + solved + ' zo ' + STEPS.length) + '.';
  }

  function setProgress() {
    var quiz = checking();
    var n = quiz ? QUIZ.length : STEPS.length;
    var done = quiz ? quizSolved : solved;
    dotsLabel.textContent = quiz ? 'Kontrola' : 'Úlohy';
    while (dotsList.children.length > n) dotsList.removeChild(dotsList.lastChild);
    while (dotsList.children.length < n) dotsList.appendChild(document.createElement('li'));
    Array.prototype.forEach.call(dotsList.children, function (li, i) {
      li.classList.toggle('is-done', i < done);
      li.classList.toggle('is-now', i === done && (stage() === 'task' || stage() === 'quiz'));
    });
    routeText();
  }

  function say(text, kind) {
    feedback.textContent = text;
    feedback.className = 'feedback' + (kind ? ' is-' + kind : '');
  }

  var flashTimer = 0, flashToken = 0;
  function flashWrong(kind, i, word) {
    var token = ++flashToken;
    clearTimeout(flashTimer);
    show(stateF, word || 'SKÚS ZNOVA', { stagger: 25, min: 1, max: 2 }).then(function () {
      if (token !== flashToken) return;
      flashTimer = setTimeout(function () {
        if (token === flashToken && flow === kind && current === i && doneOf(kind) <= i) show(stateF, listOf(kind)[i].status, { stagger: 25, min: 1, max: 2 });
      }, 900);
    });
  }

  function scrollIntoViewIfNeeded(el, block) {
    var r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) {
      el.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: block || 'nearest' });
    }
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function renderStep(kind, i) {
    var s = listOf(kind)[i];
    flow = kind;
    current = i;
    tries = 0;
    setStage(kind === 'quiz' ? 'quiz' : 'task');
    task.classList.remove('is-solved', 'has-hint');
    qEl.textContent = s.q;
    subEl.textContent = s.sub;
    say('');
    area.textContent = '';
    nextBtn.textContent = s.next || '';
    show(stateF, s.status, { stagger: 35, min: 2, max: 4 });
    setProgress();

    if (s.type === 'choice') {
      var list = el('div', 'answers');
      s.options.forEach(function (o) {
        var b = el('button', 'answer');
        b.type = 'button';
        b.appendChild(el('span', null, o.text));
        b.addEventListener('click', function () {
          if (doneOf(kind) > i) return;
          if (o.ok) {
            b.classList.add('is-right');
            list.classList.add('is-done');
            list.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
            solve(kind, i, o.say);
          } else {
            b.classList.add('is-wrong');
            b.disabled = true;
            say(o.say, 'wrong');
            flashWrong(kind, i);
          }
        });
        list.appendChild(b);
      });
      area.appendChild(list);
    }

    if (s.type === 'yesno') {
      var row = el('div', 'answers yesno');
      var yes = el('button', 'answer yes', 'Áno');
      var no = el('button', 'answer no', 'Nie');
      yes.type = no.type = 'button';
      var nos = 0;
      yes.addEventListener('click', function () {
        if (doneOf(kind) > i) return;
        yes.classList.add('is-right');
        row.classList.add('is-done');
        yes.disabled = no.disabled = true;
        solve(kind, i, s.right);
      });
      no.addEventListener('click', function () {
        if (doneOf(kind) > i) return;
        nos++;
        row.style.setProperty('--yes', String(Math.min(1 + nos * 0.7, 5)));
        row.style.setProperty('--no-size', Math.max(0.95, 1.5 - nos * 0.12) + 'rem');
        var msgs = s.refuse;
        say(msgs[nos <= msgs.length ? nos - 1 : msgs.length - 2 + (nos - msgs.length) % 2], 'wrong');
        flashWrong(kind, i, 'ZAMIETNUTÉ');
        if (!REDUCED && no.animate) {
          no.animate([
            { transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' },
            { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }
          ], { duration: 380, easing: 'ease-out' });
        }
      });
      row.appendChild(yes);
      row.appendChild(no);
      area.appendChild(row);
    }

    if (s.type === 'text') {
      var f = el('form', 'typed');
      f.setAttribute('novalidate', '');
      var input = el('input');
      input.type = 'text';
      input.placeholder = s.placeholder;
      input.autocomplete = 'off';
      input.setAttribute('autocapitalize', 'off');
      input.setAttribute('spellcheck', 'false');
      input.setAttribute('aria-label', s.q);
      var go = el('button', 'confirm', 'Overiť');
      go.type = 'submit';
      f.appendChild(input);
      f.appendChild(go);
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        if (doneOf(kind) > i) return;
        var n = norm(input.value);
        if (!n) { say('Najprv niečo napíš.', 'wrong'); input.focus(); return; }
        if (s.check(n)) {
          input.disabled = go.disabled = true;
          solve(kind, i, s.right);
          return;
        }
        tries++;
        if (tries >= 3) {
          input.disabled = go.disabled = true;
          solve(kind, i, s.giveup);
          return;
        }
        if (tries >= 2 && s.hint) {
          say(s.wrong(n) + ' Nápoveda: ' + s.hint, 'wrong');
          hintBtn.hidden = true;
        } else {
          say(s.wrong(n), 'wrong');
        }
        flashWrong(kind, i);
        input.select();
      });
      area.appendChild(f);
      task.classList.add('has-hint');
    }

    if (s.type === 'watch') {
      var hour = s.start;
      var box = el('div', 'watch');
      var face = el('span', 'flaps watch-flaps', pad2(hour) + ':00');
      face.setAttribute('aria-hidden', 'true');
      var live = el('p', 'sr-only');
      live.setAttribute('aria-live', 'polite');
      var ctr = el('div', 'watch-controls');
      var minus = el('button', 'outline', '−1 hodina');
      var plus = el('button', 'outline', '+1 hodina');
      minus.setAttribute('aria-label', 'Posunúť hodinky o hodinu späť');
      plus.setAttribute('aria-label', 'Posunúť hodinky o hodinu dopredu');
      minus.type = plus.type = 'button';
      var set = el('button', 'confirm', 'Nastaviť hodinky');
      set.type = 'button';
      ctr.appendChild(minus);
      ctr.appendChild(plus);
      box.appendChild(face);
      box.appendChild(live);
      box.appendChild(ctr);
      box.appendChild(set);
      area.appendChild(box);
      build(face);
      var setHour = function (h) {
        hour = (h + 24) % 24;
        show(face, pad2(hour) + ':00', { stagger: 30, min: 1, max: 2 });
        live.textContent = 'Hodinky ukazujú ' + hour + ':00.';
      };
      minus.addEventListener('click', function () { setHour(hour - 1); });
      plus.addEventListener('click', function () { setHour(hour + 1); });
      set.addEventListener('click', function () {
        if (doneOf(kind) > i) return;
        if (hour === s.target) {
          minus.disabled = plus.disabled = set.disabled = true;
          solve(kind, i, s.right);
        } else {
          say(hour === s.start + 1 ? 'Opačne. Greenwichský čas je za nami, nie pred nami.'
            : hour === s.start ? 'Hodinky ukazujú stále náš čas. Posuň ich.'
            : 'Ešte nie. Cieľ je od nás len o hodinu.', 'wrong');
          flashWrong(kind, i);
        }
      });
    }
  }

  function pad2(h) { return ('0' + h).slice(-2); }

  hintBtn.addEventListener('click', function () {
    var s = listOf(flow)[current];
    if (!s || !s.hint) return;
    say('Nápoveda: ' + s.hint);
    hintBtn.hidden = true;
  });

  function solve(kind, i, msg) {
    flashToken++;
    clearTimeout(flashTimer);
    if (kind === 'quiz') quizSolved = i + 1; else solved = i + 1;
    save();
    task.classList.add('is-solved');
    hintBtn.hidden = false;
    say(msg, 'right');
    setProgress();
    var lastQuiz = kind === 'quiz' && quizSolved >= QUIZ.length;
    show(stateF, lastQuiz ? 'NÁSTUP' : 'SPRÁVNE', { stagger: 35, min: 1, max: 3 });
    if (kind === 'task') {
      if (solved >= STEPS.length) {
        setTimeout(function () { finale(true); }, 1100);
        return;
      }
      show(destF, destText(solved), { base: 250, stagger: 60, min: 4, max: 8 });
    }
    setTimeout(function () { scrollIntoViewIfNeeded(nextBtn); }, 350);
  }

  function toTop() {
    var top = document.querySelector('.route').getBoundingClientRect().top;
    if (top < 0) window.scrollTo({ top: window.scrollY + top - 12, behavior: REDUCED ? 'auto' : 'smooth' });
  }

  function focusQ() {
    try { qEl.focus({ preventScroll: true }); } catch (e) { qEl.focus(); }
  }

  nextBtn.addEventListener('click', function () {
    if (flow === 'quiz') {
      if (quizSolved >= QUIZ.length) { pickStage(true); return; }
      renderStep('quiz', quizSolved);
    } else {
      renderStep('task', solved);
    }
    toTop();
    focusQ();
  });

  startBtn.addEventListener('click', function () {
    stopSpin(destF);
    show(destF, destText(solved), { stagger: 40, min: 1, max: 3 });
    renderStep('task', solved);
    focusQ();
    scrollIntoViewIfNeeded(task, 'nearest');
  });

  toQuiz.addEventListener('click', function () {
    renderStep('quiz', quizSolved);
    toTop();
    focusQ();
    scrollIntoViewIfNeeded(task, 'nearest');
  });

  /* ------------------------------------------------------------------
     Finale: the letters find their places, then the last check.
     ------------------------------------------------------------------ */
  function revealTitle() {
    document.title = 'Odlety · Brno – ' + SECRET.nom;
    title.textContent = SECRET.title;
    title.classList.remove('is-revealing');
    void title.offsetWidth;
    title.classList.add('is-revealing');
  }

  function finale(animate) {
    solved = STEPS.length;
    save();
    stopSpin(destF);
    setStage('landed');
    setProgress();
    landedLead.innerHTML = SECRET.landed;
    show(fromF, 'BRQ', { min: 0, max: 1 });
    if (!animate) {
      document.title = 'Odlety · Brno – ' + SECRET.nom;
      title.textContent = SECRET.title;
      show(destF, DEST, { min: 0, max: 0, force: true });
      destF.classList.add('is-lit');
      show(stateF, 'KONTROLA', { stagger: 35, min: 1, max: 3 });
      return;
    }
    landedSec.classList.remove('is-in');
    landedSec.classList.add('is-waiting');
    window.scrollTo({ top: 0, behavior: REDUCED ? 'auto' : 'smooth' });
    show(stateF, 'SKLADÁM', { stagger: 35, min: 2, max: 4 });
    show(destF, scrambled(), { base: 200, stagger: 40, min: 4, max: 6 })
      .then(function () { return wait(700); })
      .then(assemble)
      .then(function () {
        destF.classList.add('is-lit');
        revealTitle();
        show(stateF, 'KONTROLA', { base: 300, stagger: 45, min: 2, max: 4 });
        return wait(500);
      })
      .then(function () {
        landedSec.classList.remove('is-waiting');
        landedSec.classList.add('is-in');
      });
  }

  function pickStage(animate) {
    quizSolved = QUIZ.length;
    setStage('reveal');
    setProgress();
    finaleLead.innerHTML = SECRET.lead;
    show(stateF, 'NÁSTUP', { base: animate ? 200 : 0, stagger: 45, min: 2, max: 4 });
    dateFlaps.forEach(function (node, row) {
      show(node, dateTexts[row], { base: (animate ? 500 : 300) + row * 150, stagger: 28, min: 3, max: 6 });
    });
    if (animate) {
      var lead = finaleLead.getBoundingClientRect().top;
      window.scrollTo({ top: Math.max(0, window.scrollY + lead - 140), behavior: REDUCED ? 'auto' : 'smooth' });
    }
  }

  /* ------------------------------------------------------------------
     Date choice and the reservation e-mail
     ------------------------------------------------------------------ */
  function state() { return root.getAttribute('data-state'); }
  function setState(s) { root.setAttribute('data-state', s); }

  function checkedIndex() {
    for (var i = 0; i < radios.length; i++) if (radios[i].checked) return i;
    return -1;
  }

  function setHint(short) {
    hint.classList.remove('is-nudged');
    hint.textContent = '';
    if (!short) { hint.textContent = 'Najprv zvoľ jeden z letov.'; return; }
    hint.appendChild(document.createTextNode('Vybraný let: '));
    hint.appendChild(el('strong', null, short));
    hint.appendChild(document.createTextNode(' Otvorí sa ti e-mail, stačí ho odoslať.'));
  }

  function showChosen(idx) {
    chosenDates.forEach(function (n) { n.textContent = radios[idx].getAttribute('data-date'); });
    chosenDetails.forEach(function (n) { n.textContent = radios[idx].getAttribute('data-detail'); });
  }

  function lockRadios(locked) {
    radios.forEach(function (r) { r.disabled = locked && !r.checked; });
  }

  function markOn(idx) {
    flights.forEach(function (f, i) { f.classList.toggle('is-on', i === idx); });
  }

  var lastPicked = -1;

  function pick(idx, animate) {
    if (idx === lastPicked) return;
    if (lastPicked > -1) show(statusFlaps[lastPicked], '', { stagger: 25, min: 1, max: 2 });
    markOn(idx);
    lastPicked = idx;
    if (animate) show(dateFlaps[idx], dateTexts[idx], { force: true, stagger: 18, min: 1, max: 2 });
    show(statusFlaps[idx], 'NÁSTUP', { base: animate ? 120 : 0, stagger: 40, min: 3, max: 6 });
    root.setAttribute('data-picked', radios[idx].value);
    setHint(radios[idx].getAttribute('data-short'));
  }

  function clearOthers(idx) {
    flights.forEach(function (f, i) {
      if (i === idx) return;
      show(dateFlaps[i], '', { base: 80 * Math.abs(i - idx), stagger: 22, min: 1, max: 3 });
      show(statusFlaps[i], '', { min: 0, max: 1 });
    });
  }

  function restoreOthers(idx) {
    flights.forEach(function (f, i) {
      if (i === idx) return;
      show(dateFlaps[i], dateTexts[i], { base: 80 * Math.abs(i - idx), stagger: 26, min: 2, max: 4 });
    });
  }

  function message(idx) {
    var r = radios[idx];
    var odkaz = (note.value || '').trim();
    var subject = (TEST ? '[TEST] ' : '') + SECRET.nom + ': rezervácia termínu ' + r.getAttribute('data-short');
    var body = 'Milý Ježiško,\n\ndoletel som na letisko, prešiel kontrolou a vyberám si let s Verunkou do ' + SECRET.gen + ' v termíne:\n' +
      r.getAttribute('data-label') + '\n' + (odkaz ? '\n' + odkaz + '\n' : '') + '\nĎakujem,\nJiří\n\nP. S. Na muzikál s Verunkou pôjdem.';
    return { subject: subject, body: body };
  }

  function mailto(idx) {
    var m = message(idx);
    return 'mailto:' + TO + '?subject=' + encodeURIComponent(m.subject) + '&body=' + encodeURIComponent(m.body);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy') ? resolve() : reject(); } catch (e) { reject(e); }
      document.body.removeChild(ta);
    });
  }

  function reveal(heading) {
    heading.setAttribute('tabindex', '-1');
    try { heading.focus({ preventScroll: true }); } catch (e) { heading.focus(); }
    scrollIntoViewIfNeeded(heading, 'center');
  }

  form.addEventListener('change', function (e) {
    if (e.target && e.target.name === 'termin' && state() === 'choose') pick(radios.indexOf(e.target), true);
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var idx = checkedIndex();
    if (idx < 0) {
      hint.textContent = 'Najprv zvoľ jeden zo štyroch letov na tabuli.';
      hint.classList.add('is-nudged');
      radios[0].focus({ preventScroll: true });
      flights[0].closest('.board').scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth', block: 'start' });
      statusFlaps.forEach(function (node, i) {
        show(node, 'VYBER', { base: i * 90, stagger: 30, min: 1, max: 2 }).then(function () {
          if (checkedIndex() !== i) show(node, '', { base: 900, stagger: 30, min: 0, max: 1 });
        });
      });
      return;
    }
    var href = mailto(idx);
    mailAgain.href = href;
    showChosen(idx);
    lockRadios(true);
    show(statusFlaps[idx], 'E-MAIL', { stagger: 45, min: 1, max: 3 });
    setState('mailing');
    window.location.href = href;
    setTimeout(function () { reveal(mailingHeading); }, 400);
  });

  doneBtn.addEventListener('click', function () {
    var idx = checkedIndex();
    if (idx < 0) return;
    save({ date: radios[idx].value, odkaz: note.value || '', done: true });
    show(statusFlaps[idx], 'ODBAVENÉ', { stagger: 45, min: 1, max: 3 });
    clearOthers(idx);
    setState('done');
    reveal(doneHeading);
  });

  copyBtn.addEventListener('click', function () {
    var idx = checkedIndex();
    if (idx < 0) return;
    var m = message(idx);
    copyText('Komu: ' + TO + '\nPredmet: ' + m.subject + '\n\n' + m.body).then(function () {
      copyBtn.textContent = 'Skopírované, vlož ho do e-mailu';
    }, function () {
      copyBtn.textContent = 'Kopírovanie nevyšlo, prepíš termín ručne';
    });
  });

  changeBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var idx = checkedIndex();
      var wasDone = state() === 'done';
      save({ date: null, odkaz: '', done: false });
      lockRadios(false);
      setState('choose');
      copyBtn.textContent = 'Skopírovať text rezervácie';
      if (idx > -1) {
        setHint(radios[idx].getAttribute('data-short'));
        if (wasDone) restoreOthers(idx);
        show(statusFlaps[idx], 'NÁSTUP', { stagger: 40, min: 1, max: 3 });
        radios[idx].focus();
      }
    });
  });

  /* ------------------------------------------------------------------
     The flight to the airport comes first.
     ------------------------------------------------------------------ */
  var gameEl = $('#game');

  function startGame() {
    setStage('game');
    if (FINE) {
      $('.g-tip').textContent = 'Drž medzerník alebo myš';
      $('.g-how').innerHTML = '<strong>Drž medzerník</strong> alebo tlačidlo myši a stúpaš. <strong>Pusti</strong> a klesáš. Vyhni sa mrakom, domom aj vtákom.';
    }
    var dbg = TEST ? (window.__flight = {}) : null;
    var info = window.Flight.mount({
      root: gameEl,
      canvas: $('#game-canvas'),
      toast: $('#g-toast'),
      sheet: $('.g-win'),
      head: 'jirka.webp',
      arm: 'arm.webp',
      cp: store.cp | 0,
      easy: !!store.easy,
      crashes: store.crashes | 0,
      auto: AUTOTEST,
      autoCrash: AUTOTEST,
      autoLag: TEST ? parseFloat((Q.match(/[?&]lag=([\d.]+)/) || [])[1]) || 0 : 0,
      timeScale: TS,
      debug: dbg,
      onSave: function (st) { save({ cp: st.cp, easy: st.easy, crashes: st.crashes }); },
      onCrash: crashSheet,
      onWin: winSheet
    });
    if (info.cp > 0) {
      var r = $('#g-resume');
      r.hidden = false;
      r.textContent = 'Pokračuješ od kontrolného bodu ' + info.cp + ' z ' + info.checkpoints + '.';
      $('#g-go').textContent = 'Pokračovať v lete';
    }
  }

  function crashSheet() {
    var st = window.Flight.state();
    $('#g-crash-h').textContent = window.Flight.head();
    $('#g-crash-why').textContent = window.Flight.why() + ' ' +
      (st.cp ? 'Pokračuješ od kontrolného bodu ' + st.cp + '.' : 'Letíš znova od začiatku.');
    $('#g-easy').hidden = st.easy || st.crashes < 5;
    $('#g-auto').hidden = st.crashes < 10;
  }

  function winSheet(byAuto) {
    if (byAuto) $('#g-win-text').textContent = 'Autopilot ťa doniesol až na letisko. Teraz ťa čaká odbavenie a na jeho konci zistíš, kam letíš s Verunkou.';
    setTimeout(function () {
      try { $('#g-done').focus({ preventScroll: true }); } catch (e) {}
    }, 500);
  }

  $('#g-go').addEventListener('click', function () { window.Flight.begin(); });
  $('#g-retry').addEventListener('click', function () { window.Flight.retry(); });
  $('#g-easy').addEventListener('click', function () { window.Flight.setEasy(true); window.Flight.retry(); });
  $('#g-auto').addEventListener('click', function () { window.Flight.setAuto(true); window.Flight.retry(); });
  $('#g-done').addEventListener('click', function () {
    save({ flown: true });
    window.Flight.unmount();
    enterAirport(true);
  });

  function enterAirport(fresh) {
    setStage('intro');
    window.scrollTo(0, 0);
    setProgress();
    show(fromF, 'BRQ', { base: fresh ? 300 : 200, stagger: 70, min: 3, max: 6 });
    if (solved > 0) {
      show(destF, destText(solved), { base: 300, stagger: 50, min: 3, max: 6 });
      show(stateF, STEPS[solved].status, { base: 400, stagger: 35 });
      startBtn.textContent = 'Pokračovať na letisku';
    } else {
      show(stateF, 'PRÍLET', { base: 400, stagger: 35 });
      spin(destF);
    }
    if (fresh) {
      title.classList.remove('is-revealing');
      void title.offsetWidth;
      title.classList.add('is-revealing');
    }
  }

  /* ------------------------------------------------------------------
     Persistence: progress survives closing the page.
     ------------------------------------------------------------------ */
  var store = {};
  function save(extra) {
    if (extra) for (var k in extra) store[k] = extra[k];
    store.solved = solved;
    store.quiz = quizSolved;
    store.perm = perm;
    store.order = order;
    if (TEST) return;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) {}
  }
  function load() {
    try { var raw = localStorage.getItem(STORE_KEY); return raw ? JSON.parse(raw) : {}; } catch (e) { return {}; }
  }

  /* ------------------------------------------------------------------
     First paint
     ------------------------------------------------------------------ */
  mailTo.textContent = TO;
  if (TEST) root.setAttribute('data-test', '');
  if (RESET) {
    try { localStorage.removeItem(STORE_KEY); localStorage.removeItem('odlet-v1'); } catch (e) {}
  }
  store = TEST || RESET ? {} : load();
  if (NOGAME) store.flown = true;

  if (isPerm(store.perm) && nothingInPlace(store.perm) && isPerm(store.order) && store.order[N - 1] === store.perm.indexOf(0)) {
    perm = store.perm; order = store.order;
  } else {
    var sc = makeScramble();
    perm = sc.perm; order = sc.order;
  }
  solved = Math.max(0, Math.min(STEPS.length, store.solved | 0));
  quizSolved = Math.max(0, Math.min(QUIZ.length, store.quiz | 0));
  save();

  if (!store.flown) {
    startGame();
  } else if (solved < STEPS.length) {
    enterAirport(false);
  } else {
    finale(false);
    if (quizSolved > 0 && quizSolved < QUIZ.length) {
      renderStep('quiz', quizSolved);
    } else if (quizSolved >= QUIZ.length) {
      pickStage(false);
      var savedIdx = -1;
      radios.forEach(function (r, i) { if (r.value === store.date) savedIdx = i; });
      if (savedIdx > -1) {
        radios[savedIdx].checked = true;
        lastPicked = savedIdx;
        markOn(savedIdx);
        root.setAttribute('data-picked', store.date);
        note.value = store.odkaz || '';
        showChosen(savedIdx);
        mailAgain.href = mailto(savedIdx);
        setHint(radios[savedIdx].getAttribute('data-short'));
        if (store.done) {
          show(statusFlaps[savedIdx], 'ODBAVENÉ', { base: 500, stagger: 40, min: 2, max: 4 });
          lockRadios(true);
          setState('done');
        }
      }
    }
  }
})();
