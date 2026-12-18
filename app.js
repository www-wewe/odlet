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
  var SECRET = JSON.parse(dec('eyJkZXN0IjogIkxPTkTDnU4iLCAibm9tIjogIkxvbmTDvW4iLCAiZ2VuIjogIkxvbmTDvW5hIiwgInRpdGxlIjogIkppxZnDrSwgbGV0w61tZSBkbyBMb25kw71uYS4iLCAibGVhZCI6ICLDgW5vLCA8c3Ryb25nPmRvIExvbmTDvW5hPC9zdHJvbmc+LCBzcG9sdSBhIHYgemltZSAyMDI3LiBMZXRlbmt5IHPDuiB0dm9qIHZpYW5vxI1uw70gZGFyxI1layBhIHRlcm3DrW4gdnliZXLDocWhIHR5OiB6dm/EviBqZWRlbiB6IGxldG92IGEgcG/FoWxpIG1pIHJlemVydsOhY2l1LiIsICJvayI6IFsibG9uZHluIiwgImxvbmRvbiJdLCAiZ2l2ZXVwIjogIkRvIExvbmTDvW5hISBOZXZhZMOtLCBhaiB0YWsgc2kgdG8genZsw6Fkb2wuIiwgInJpZ2h0IjogIsOBbm8sIGRvIExvbmTDvW5hISJ9'));
  var TO = ['lenkova.veronika99', 'gmail.com'].join('@');
  var STORE_KEY = 'odlet-v1';
  var TEST = /[?&]test\b/.test(location.search);
  var RESET = /[?&]reset\b/.test(location.search);

  var REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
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
  var progress = Array.prototype.slice.call(document.querySelectorAll('.progress li'));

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
     The airport: six steps, each one reveals part of the destination.
     ------------------------------------------------------------------ */
  var DEST = SECRET.dest;
  var REVEAL = [5, 1, 3, 2, 4, 0]; // position uncovered by step i

  function destText(solved) {
    var chars = '??????'.split('');
    for (var i = 0; i < Math.min(solved, REVEAL.length); i++) chars[REVEAL[i]] = DEST.charAt(REVEAL[i]);
    return chars.join('');
  }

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
        { text: 'Občiansky preukaz', say: 'Ten by tam, kam letíme, nestačil.' },
        { text: 'Cestovný pas', ok: true, say: 'Áno, pas. S občianskym by si tam neprešiel. Na tabuli sa rozsvietil odlet aj prvé písmeno cieľa.' },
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
      sub: 'Pri pasovej kontrole ti prezradím jedno: cieľ nie je v Európskej únii ani v Schengene.',
      type: 'choice',
      options: [
        { text: 'Frankom', say: 'Švajčiarsko je v Schengene, tam by sme cez pasovú kontrolu nešli.' },
        { text: 'Zlotým', say: 'Poľsko je v únii aj v Schengene.' },
        { text: 'Librou', ok: true, say: 'Správne, librami. Cieľ sa pomaly ukazuje.' },
        { text: 'Forintom', say: 'Maďarsko je v únii aj v Schengene.' }
      ]
    },
    {
      status: 'DUTY FREE', next: 'Ďalej: brána',
      q: 'Čo sa tam tradične pije o piatej poobede?',
      sub: 'V duty free si kúpime niečo na cestu. Napíš odpoveď.',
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
      q: 'Tak kam letíme?',
      sub: 'Tabuľa ti už skoro všetko prezradila. Napíš cieľ.',
      type: 'text', placeholder: 'Cieľ cesty',
      hint: 'Chýba len prvé písmeno. Je to hlavné mesto.',
      check: function (n) {
        return SECRET.ok.some(function (a) { return n.indexOf(a) > -1; }) || n === 'lon';
      },
      wrong: function () { return 'To nie je ono. Pozri sa ešte raz na tabuľu.'; },
      right: SECRET.right,
      giveup: SECRET.giveup
    }
  ];

  var solved = 0;
  var current = -1;
  var tries = 0;

  function routeText() {
    var d = destText(solved).split('').map(function (c) { return c === '?' ? 'neznáme písmeno' : c; }).join(', ');
    routeSr.textContent = 'Odlet: ' + (solved >= 1 ? 'Brno' : 'zatiaľ neznámy') + '. Cieľ: ' +
      (solved >= STEPS.length ? SECRET.nom : d) + '. Splnené úlohy: ' + solved + ' zo ' + STEPS.length + '.';
  }

  function setProgress() {
    progress.forEach(function (li, i) {
      li.classList.toggle('is-done', i < solved);
      li.classList.toggle('is-now', i === solved && root.getAttribute('data-stage') === 'task');
    });
    routeText();
  }

  function say(text, kind) {
    feedback.textContent = text;
    feedback.className = 'feedback' + (kind ? ' is-' + kind : '');
  }

  function flashWrong(i) {
    show(stateF, 'SKÚS ZNOVA', { stagger: 25, min: 1, max: 2 }).then(function () {
      setTimeout(function () {
        if (current === i && solved <= i) show(stateF, STEPS[i].status, { stagger: 25, min: 1, max: 2 });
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

  function renderTask(i) {
    var s = STEPS[i];
    current = i;
    tries = 0;
    root.setAttribute('data-stage', 'task');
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
        if (o.code) b.appendChild(el('span', 'code', o.code));
        b.appendChild(el('span', null, o.text));
        b.addEventListener('click', function () {
          if (solved > i) return;
          if (o.ok) {
            b.classList.add('is-right');
            list.classList.add('is-done');
            list.querySelectorAll('button').forEach(function (x) { x.disabled = true; });
            solve(i, o.say);
          } else {
            b.classList.add('is-wrong');
            b.disabled = true;
            say(o.say, 'wrong');
            flashWrong(i);
          }
        });
        list.appendChild(b);
      });
      area.appendChild(list);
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
        if (solved > i) return;
        var n = norm(input.value);
        if (!n) { say('Najprv niečo napíš.', 'wrong'); input.focus(); return; }
        if (s.check(n)) {
          input.disabled = go.disabled = true;
          solve(i, s.right);
          return;
        }
        tries++;
        if (tries >= 3) {
          input.disabled = go.disabled = true;
          solve(i, s.giveup);
          return;
        }
        if (tries >= 2 && s.hint) {
          say(s.wrong(n) + ' Nápoveda: ' + s.hint, 'wrong');
          hintBtn.hidden = true;
        } else {
          say(s.wrong(n), 'wrong');
        }
        flashWrong(i);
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
      function setHour(h) {
        hour = (h + 24) % 24;
        show(face, pad2(hour) + ':00', { stagger: 30, min: 1, max: 2 });
        live.textContent = 'Hodinky ukazujú ' + hour + ':00.';
      }
      minus.addEventListener('click', function () { setHour(hour - 1); });
      plus.addEventListener('click', function () { setHour(hour + 1); });
      set.addEventListener('click', function () {
        if (solved > i) return;
        if (hour === s.target) {
          minus.disabled = plus.disabled = set.disabled = true;
          solve(i, s.right);
        } else {
          say(hour === s.start + 1 ? 'Opačne. Greenwichský čas je za nami, nie pred nami.'
            : hour === s.start ? 'Hodinky ukazujú stále náš čas. Posuň ich.'
            : 'Ešte nie. Cieľ je od nás len o hodinu.', 'wrong');
          flashWrong(i);
        }
      });
    }
  }

  function pad2(h) { return ('0' + h).slice(-2); }

  function showHint() {
    var s = STEPS[current];
    if (!s.hint) return;
    say('Nápoveda: ' + s.hint);
    hintBtn.hidden = true;
  }

  hintBtn.addEventListener('click', showHint);

  function solve(i, msg) {
    solved = i + 1;
    save();
    task.classList.add('is-solved');
    hintBtn.hidden = false;
    say(msg, 'right');
    setProgress();
    show(stateF, 'SPRÁVNE', { stagger: 35, min: 1, max: 3 });
    if (i === 0) show(fromF, 'BRQ', { stagger: 70, min: 3, max: 6 });
    if (solved >= STEPS.length) {
      setTimeout(function () { finale(true); }, 1100);
      return;
    }
    show(destF, destText(solved), { base: 250, stagger: 60, min: 4, max: 8 });
    setTimeout(function () { scrollIntoViewIfNeeded(nextBtn); }, 350);
  }

  nextBtn.addEventListener('click', function () {
    renderTask(solved);
    var top = document.querySelector('.route').getBoundingClientRect().top;
    if (top < 0) window.scrollTo({ top: window.scrollY + top - 12, behavior: REDUCED ? 'auto' : 'smooth' });
    try { qEl.focus({ preventScroll: true }); } catch (e) { qEl.focus(); }
  });

  startBtn.addEventListener('click', function () {
    stopSpin(destF);
    show(destF, destText(solved), { stagger: 40, min: 1, max: 3 });
    renderTask(solved);
    try { qEl.focus({ preventScroll: true }); } catch (e) { qEl.focus(); }
    scrollIntoViewIfNeeded(task, 'nearest');
  });

  /* ------------------------------------------------------------------
     Finale: the board lands on the destination, then the date choice.
     ------------------------------------------------------------------ */
  function finale(animate) {
    solved = STEPS.length;
    root.setAttribute('data-stage', 'reveal');
    setProgress();
    document.title = 'Odlety · Brno – ' + SECRET.nom;
    title.textContent = SECRET.title;
    finaleLead.innerHTML = SECRET.lead;
    show(fromF, 'BRQ', { min: 0, max: 1 });
    show(stateF, 'NÁSTUP', { base: animate ? 600 : 0, stagger: 45, min: 2, max: 4 });
    if (animate) {
      title.classList.remove('is-revealing');
      void title.offsetWidth;
      title.classList.add('is-revealing');
      window.scrollTo({ top: 0, behavior: REDUCED ? 'auto' : 'smooth' });
      show(destF, DEST, { base: 300, stagger: 110, min: 8, max: 12, force: true }).then(function () {
        destF.classList.add('is-lit');
      });
      dateFlaps.forEach(function (node, row) {
        show(node, dateTexts[row], { base: 1800 + row * 150, stagger: 28, min: 3, max: 6 });
      });
    } else {
      show(destF, DEST, { min: 0, max: 0 });
      destF.classList.add('is-lit');
      dateFlaps.forEach(function (node, row) {
        show(node, dateTexts[row], { base: 300 + row * 120, stagger: 28, min: 2, max: 4 });
      });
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
    var body = 'Ahoj,\n\nprešiel som letiskom a vyberám si let do ' + SECRET.gen + ' v termíne:\n' +
      r.getAttribute('data-label') + '\n' + (odkaz ? '\n' + odkaz + '\n' : '') + '\nJiří';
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
     Persistence: progress survives closing the page.
     ------------------------------------------------------------------ */
  var store = {};
  function save(extra) {
    if (extra) for (var k in extra) store[k] = extra[k];
    store.solved = solved;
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
  if (RESET) { try { localStorage.removeItem(STORE_KEY); } catch (e) {} }
  store = TEST || RESET ? {} : load();
  solved = Math.max(0, Math.min(STEPS.length, store.solved | 0));

  if (solved >= STEPS.length) {
    finale(false);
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
  } else {
    setProgress();
    if (solved > 0) {
      show(fromF, 'BRQ', { base: 200, min: 2, max: 4 });
      show(destF, destText(solved), { base: 300, stagger: 50, min: 3, max: 6 });
      show(stateF, STEPS[solved].status, { base: 400, stagger: 35 });
      startBtn.textContent = 'Pokračovať na letisku';
    } else {
      // Nobody knows the destination yet: the board keeps searching.
      spin(destF);
    }
  }
})();
