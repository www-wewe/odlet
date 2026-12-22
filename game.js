/* Let na letisko: drž prst na obrazovke a stúpaš, pusti a klesáš. */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
     Tuning. The world is VH units tall; everything scales from that.
     ------------------------------------------------------------------ */
  var VH = 640;
  var HEAD_H = 54, HEAD_W = HEAD_H * 300 / 439;
  var ARM = HEAD_H * 0.98;
  var HIT_RX = HEAD_W * 0.40, HIT_RY = HEAD_H * 0.41;
  var STEP = 1 / 120;
  var PHYS = { down: 1150, up: 1250, flip: 1.5, vUp: 390, vDown: 450 };
  var EASY_GAP = 22, EASY_SPEED = 0.86;
  var SPIRE = 34;

  var PHASES = [
    { n: 14, speed: 132, space: 252, gap: 222, delta: 150, move: 0, birds: 0, balloons: 0 },
    { n: 16, speed: 148, space: 238, gap: 198, delta: 190, move: 0.4, birds: 0.34, balloons: 0 },
    { n: 18, speed: 162, space: 226, gap: 182, delta: 215, move: 0.34, birds: 0.24, balloons: 0.3 }
  ];

  var CP_TOAST = ['', 'Kontrolný bod · prichádza búrka', 'Kontrolný bod · Brno na dohľad'];
  var HEADS = ['Bum.', 'Au.', 'Ups.', 'Ešte raz.', 'Ajaj.'];
  var WHY = {
    cloud: 'Narazil si do mraku.',
    storm: 'Búrkový mrak bol tvrdší, ako vyzeral.',
    block: 'Panelák neuhol.',
    tower: 'Vysielač stál pevne.',
    spire: 'Kostolná veža bola vyššia.',
    bird: 'Vták mal prednosť.',
    balloon: 'Balón nemal kam uhnúť.',
    ground: 'Pristávať budeš až na letisku.'
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mulberry(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hash(a, b, c) {
    var h = (a * 374761393 + b * 668265263 + c * 1274126177) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  /* ------------------------------------------------------------------
     The course is the same every time, so it can be learned.
     ------------------------------------------------------------------ */
  function pickBottom(p, r) {
    var v = r();
    if (p === 0) return v < 0.8 ? 'block' : 'tower';
    if (p === 1) return v < 0.5 ? 'tower' : 'block';
    return v < 0.55 ? 'spire' : 'block';
  }

  function buildCourse() {
    var r = mulberry(20270116);
    var obs = [], extras = [], cps = [], x = 600, y = VH * 0.5, pending = null;
    PHASES.forEach(function (ph, p) {
      cps.push(x - 320);
      for (var i = 0; i < ph.n; i++) {
        var w = 58 + r() * 14;
        var lo = ph.gap / 2 + 50, hi = VH - ph.gap / 2 - 40;
        var ny = p === 0 && i === 0 ? VH * 0.55 : clamp(y + (r() * 2 - 1) * ph.delta, lo, hi);
        var o = { x: x, w: w, y: ny, gap: ph.gap, p: p, amp: 0, per: 3, ph0: 0, seed: (r() * 1e9) | 0 };
        o.bottom = pickBottom(p, r);
        o.top = p === 1 ? 'storm' : 'cloud';
        if (i > 0 && r() < ph.move) {
          // The cloud breathes up and down but never closes the gap below ph.gap.
          o.amp = 18 + r() * 20; o.per = 2.4 + r() * 1.4; o.ph0 = r() * 6.283;
          o.y = Math.max(o.y, 46 + o.gap / 2 + 2 * o.amp);
        }
        obs.push(o);
        if (pending) {
          pending.y = clamp((pending.a.y + o.y) / 2 + pending.off, 70, VH - 80);
          pending.a = null;
          pending = null;
        }
        y = o.y;
        var adv = ph.space * (0.94 + r() * 0.12);
        if (i > 0 && i < ph.n - 1) {
          var roll = r();
          if (roll < ph.birds) {
            pending = { kind: 'bird', a: o, off: (r() < 0.5 ? -1 : 1) * (26 + r() * 34), r: 11, bob: 14, per: 1.2 + r() * 0.5, ph0: r() * 6.283 };
          } else if (roll < ph.birds + ph.balloons) {
            adv += 130;
            pending = { kind: 'balloon', a: o, off: (r() < 0.5 ? -1 : 1) * (38 + r() * 20), r: 25, bob: 12, per: 3.6, ph0: r() * 6.283 };
          }
          if (pending) { pending.x = x + w + (adv - w) / 2; extras.push(pending); }
        }
        x += adv;
      }
      x += 260;
    });
    var last = obs[obs.length - 1];
    var land = last.x + last.w + 330;
    return { obs: obs, extras: extras, cps: cps, land: land, tx: land + 260, runway: last.x - 200 };
  }

  function makeSkyline(seed, period, minW, maxW, minH, maxH, winRate) {
    var r = mulberry(seed), b = [], x = 0;
    while (x < period - minW) {
      var w = Math.min(minW + r() * (maxW - minW), period - x);
      var h = minH + r() * (maxH - minH);
      var wins = [];
      for (var wy = 10; wy < h - 6; wy += 13) {
        for (var wx = 4; wx < w - 6; wx += 9) if (r() < winRate) wins.push(wx, wy);
      }
      b.push({ x: x, w: w, h: h, wins: wins, mast: r() < 0.18 });
      x += w + (r() < 0.3 ? r() * 14 : 0);
    }
    return { period: period, b: b };
  }

  /* ------------------------------------------------------------------
     State
     ------------------------------------------------------------------ */
  var o = null;              // options from the page
  var rootEl, cv, ctx;
  var cw = 0, ch = 0, dpr = 1, k = 1, viewW = 0, groundU = 60, safeTop = 0;
  var course, farA, farB;
  var camX = 0, psx = 0, psxT = 0, py = VH * 0.5, vy = 0, tilt = 0, armPh = 0, armA = 0;
  var mode = 'intro', T = 0, clock = 0, drift = 0;
  var pointers = {}, keyHold = false, holding = false;
  var cp = 0, crashes = 0, easy = false, auto = false;
  var crashT = 0, spin = 0, crashWhat = '', shake = 0, flash = 0;
  var landV = 0, landA = 0, wonT = 0, camY = 0;
  var obsIdx = 0, gT = 0, gB = 0;
  var raf = 0, last = 0, acc = 0, timeScale = 1;
  var head = new Image(), armImg = new Image();
  var flakes = [], stars = [], puffs = [], lagQ = [];
  var bolt = 0, nextBolt = 4, puffT = 0, endToast = false, worldA = 0;
  var skyG = null, cloudG = null, stormG = null, shadeG = null;

  function px() { return camX + psx; }
  function phaseAt(x) { return x >= course.cps[2] ? 2 : x >= course.cps[1] ? 1 : 0; }
  function speed() { return PHASES[phaseAt(px())].speed * (easy ? EASY_SPEED : 1); }

  function gap(ob) {
    var b = easy ? EASY_GAP : 0;
    gB = ob.y + ob.gap / 2 + b;
    gT = ob.y - ob.gap / 2 - b - (ob.amp ? ob.amp * (1 + Math.sin(T * 6.2832 / ob.per + ob.ph0)) : 0);
  }

  function bobOf(e) { return e.y + e.bob * Math.sin(T * 6.2832 / e.per + e.ph0); }

  /* ------------------------------------------------------------------
     Layout
     ------------------------------------------------------------------ */
  function resize() {
    var r = rootEl.getBoundingClientRect();
    cw = Math.max(1, r.width); ch = Math.max(1, r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    var groundPx = clamp(ch * 0.085, 44, 84);
    k = (ch - groundPx) / VH;
    groundU = groundPx / k;
    viewW = cw / k;
    safeTop = parseFloat(getComputedStyle(rootEl).paddingTop) || 0;
    psxT = targetPsx();
    if (mode === 'intro') psx = psxT;
    skyG = ctx.createLinearGradient(0, 0, 0, ch - groundPx);
    skyG.addColorStop(0, '#04050a');
    skyG.addColorStop(0.55, '#0d1018');
    skyG.addColorStop(1, '#262220');
    cloudG = ctx.createLinearGradient(0, 0, 0, VH);
    cloudG.addColorStop(0, '#1d2129');
    cloudG.addColorStop(1, '#2f3541');
    stormG = ctx.createLinearGradient(0, 0, 0, VH);
    stormG.addColorStop(0, '#14161c');
    stormG.addColorStop(1, '#232733');
    shadeG = ctx.createLinearGradient(0, 0, 0, safeTop + 64);
    shadeG.addColorStop(0, 'rgba(4,5,8,0.75)');
    shadeG.addColorStop(1, 'rgba(4,5,8,0)');
  }

  function targetPsx() {
    if (mode === 'intro') return viewW / 2;
    if (mode === 'landing' || mode === 'arrived' || mode === 'won') return clamp(viewW * 0.2, 56, 240);
    return clamp(viewW * 0.26, 84, 230);
  }

  /* ------------------------------------------------------------------
     Modes
     ------------------------------------------------------------------ */
  function setMode(m) {
    mode = m;
    rootEl.setAttribute('data-mode', m);
    psxT = targetPsx();
  }

  function placeAt(c, snap) {
    cp = c;
    T = 0;
    psxT = targetPsx();
    if (snap) psx = psxT;
    camX = c ? course.cps[c] - psxT : 0;
    py = VH * 0.46; vy = 0; tilt = 0; spin = 0; camY = 0; lagQ.length = 0;
    obsIdx = 0;
    puffs.length = 0;
    endToast = false;
  }

  function begin() {
    setMode('ready');
    placeAt(cp, cp > 0);
    if (cp) toast('Pokračuješ od kontrolného bodu ' + cp);
  }

  function go() {
    if (mode !== 'ready') return;
    setMode('play');
  }

  function crash(what) {
    if (auto && !o.autoCrash) return;
    crashWhat = what;
    crashes++;
    setMode('crash');
    crashT = 0;
    vy = Math.min(vy, 0) - 240;
    shake = 1; flash = 1;
    try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) {}
    if (o.onSave) o.onSave({ cp: cp, easy: easy, crashes: crashes });
    if (o.onCrash) o.onCrash(what);
  }

  function retry() {
    setMode('ready');
    placeAt(cp, true);
  }

  function land() {
    setMode('landing');
    landV = speed();
    var dist = Math.max(60, course.tx - 46 - px());
    landA = landV * landV / (2 * dist);
  }

  /* ------------------------------------------------------------------
     Collision
     ------------------------------------------------------------------ */
  function hitRect(cx, cy, x0, y0, x1, y1) {
    var nx = cx < x0 ? x0 : cx > x1 ? x1 : cx;
    var ny = cy < y0 ? y0 : cy > y1 ? y1 : cy;
    var dx = (nx - cx) / HIT_RX, dy = (ny - cy) / HIT_RY;
    return dx * dx + dy * dy < 1;
  }

  function hitBall(cx, cy, x, y, r) {
    var dx = (x - cx) / (HIT_RX + r), dy = (y - cy) / (HIT_RY + r);
    return dx * dx + dy * dy < 1;
  }

  function collide() {
    var x = px(), y = py;
    if (y + HIT_RY > VH) return 'ground';
    var obs = course.obs;
    for (var i = obsIdx; i < obs.length; i++) {
      var ob = obs[i];
      if (ob.x > x + HIT_RX) break;
      if (ob.x + ob.w < x - HIT_RX) continue;
      gap(ob);
      if (hitRect(x, y, ob.x, -999, ob.x + ob.w, gT)) return ob.top;
      if (ob.bottom === 'tower') { if (hitRect(x, y, ob.x + ob.w * 0.16, gB, ob.x + ob.w * 0.84, VH + 99)) return 'tower'; }
      else if (ob.bottom === 'spire') {
        if (hitRect(x, y, ob.x, gB + SPIRE, ob.x + ob.w, VH + 99) ||
            hitRect(x, y, ob.x + ob.w * 0.34, gB + 8, ob.x + ob.w * 0.66, gB + SPIRE)) return 'spire';
      } else if (hitRect(x, y, ob.x, gB, ob.x + ob.w, VH + 99)) return 'block';
    }
    var ex = course.extras;
    for (var j = 0; j < ex.length; j++) {
      var e = ex[j];
      if (Math.abs(e.x - x) > 80) continue;
      var ey = bobOf(e);
      if (hitBall(x, y, e.x, ey, e.r - 2)) return e.kind;
      if (e.kind === 'balloon' && hitRect(x, y, e.x - 6, ey + e.r + 8, e.x + 6, ey + e.r + 17)) return 'balloon';
    }
    return '';
  }

  /* Autopilot: aim for the middle of the gap, and plan one column ahead around anything in the air. */
  function autopilot() {
    var x = px(), obs = course.obs, ex = course.extras;
    var i = obsIdx;
    while (i < obs.length && obs[i].x + obs[i].w + HIT_RX <= x) i++;
    var cur = obs[i], nxt = obs[i + 1];
    if (!cur) return py > VH * 0.5;
    gap(cur);
    var lo = gT + HIT_RY + 18, hi = gB - HIT_RY - 18;
    var center = gB - cur.gap / 2 - (easy ? EASY_GAP : 0) + 4;
    var target = center;
    var inCol = x + HIT_RX > cur.x - 30;
    var after = nxt ? nxt.y + 4 : VH * 0.5;
    var limitX = inCol && nxt ? nxt.x : cur.x;
    for (var j = 0; j < ex.length; j++) {
      var e = ex[j];
      if (e.x + e.r + HIT_RX < x || e.x > limitX) continue;
      var ey = bobOf(e);
      var side = (inCol ? after : center) >= ey ? 1 : -1;
      if (!inCol && e.x - x < 90) side = py >= ey ? 1 : -1;
      var room = e.r + HIT_RY + e.bob + 12 + (e.kind === 'balloon' && side > 0 ? 18 : 0);
      target = ey + side * room;
      break;
    }
    if (inCol) target = clamp(target, Math.max(lo, center - 30), Math.min(hi, center + 30));
    var ahead = 0.16 + (o.autoLag || 0);
    return (py + vy * ahead) - target > 0;
  }

  /* ------------------------------------------------------------------
     Simulation
     ------------------------------------------------------------------ */
  function update(dt) {
    clock += dt;
    psx += (psxT - psx) * Math.min(1, dt * 3.2);
    drift += dt * (mode === 'play' ? 0 : 9);

    var hold = holding;
    if (auto && mode === 'play') {
      hold = autopilot();
      if (o.autoLag) { lagQ.push(hold); hold = lagQ.length > o.autoLag / STEP ? lagQ.shift() : false; }
    }

    if (mode === 'intro' || mode === 'ready') {
      py += ((mode === 'intro' ? VH * 0.5 : VH * 0.46) + Math.sin(clock * 2.3) * 9 - py) * Math.min(1, dt * 3);
      vy = 0;
      tilt += (Math.sin(clock * 1.6) * 0.05 - tilt) * Math.min(1, dt * 4);
      armA = -6 + Math.sin(clock * 3.4) * 9;
    } else if (mode === 'play') {
      T += dt;
      camX += speed() * dt;
      var a = hold ? -PHYS.up * (vy > 0 ? PHYS.flip : 1) : PHYS.down * (vy < 0 ? PHYS.flip : 1);
      vy = clamp(vy + a * dt, -PHYS.vUp, PHYS.vDown);
      py += vy * dt;
      if (py - HIT_RY < 2) { py = 2 + HIT_RY; if (vy < 0) vy = 0; }
      tilt += (clamp(vy / PHYS.vDown * 0.34, -0.3, 0.36) - tilt) * Math.min(1, dt * 10);
      if (hold) { armPh += dt * 6.2832 * 6.5; armA = -6 + 26 * Math.sin(armPh); }
      else armA += (-30 + Math.sin(clock * 13) * 4 - armA) * Math.min(1, dt * 9);

      var x = px();
      while (obsIdx < course.obs.length && course.obs[obsIdx].x + course.obs[obsIdx].w < camX - 60) obsIdx++;
      for (var c = cp + 1; c < course.cps.length; c++) {
        if (x >= course.cps[c]) {
          cp = c;
          toast(CP_TOAST[c]);
          if (o.onSave) o.onSave({ cp: cp, easy: easy, crashes: crashes });
        }
      }
      if (!endToast && x > course.obs[course.obs.length - 1].x + 60) { endToast = true; toast('Letisko na dohľad'); }
      if (hold) emitPuffs(dt);
      var hit = collide();
      if (hit) crash(hit);
      else if (x >= course.land) land();
      if (o.debug) o.debug.maxX = Math.max(o.debug.maxX || 0, x);
    } else if (mode === 'crash' || mode === 'dead') {
      crashT += dt;
      vy = Math.min(vy + 1500 * dt, 700);
      py = Math.min(py + vy * dt, VH + 40);
      spin += dt * 7;
      armA += (38 - armA) * Math.min(1, dt * 6);
      if (mode === 'crash' && crashT > 0.95) setMode('dead');
    } else if (mode === 'landing' || mode === 'arrived' || mode === 'won') {
      landV = Math.max(0, landV - landA * dt);
      camX += landV * dt;
      var gy = VH - HEAD_H * 0.5 + 2;
      py += (gy - py) * Math.min(1, dt * 2.4);
      tilt += (0 - tilt) * Math.min(1, dt * 5);
      armA = -4 + Math.sin(clock * 5) * 11;
      if (mode === 'landing' && landV < 1 && Math.abs(py - gy) < 3) { setMode('arrived'); wonT = 0; }
      if (mode === 'arrived') {
        wonT += dt;
        if (wonT > 1.3) { setMode('won'); if (o.onWin) o.onWin(auto); }
      }
      if (mode === 'won') {
        // lift the scene so the airport stays visible above the sheet
        var lift = o.sheet ? (o.sheet.offsetHeight + 24) / k : VH * 0.4;
        camY += (Math.min(lift, VH * 0.6) - camY) * Math.min(1, dt * 3);
      }
    }

    worldA += ((mode === 'intro' ? 0 : 1) - worldA) * Math.min(1, dt * 3);
    shake = Math.max(0, shake - dt * 3);
    flash = Math.max(0, flash - dt * 6);
    if (phaseAt(px()) === 1 && mode === 'play') {
      nextBolt -= dt;
      if (nextBolt < 0) { bolt = 1; nextBolt = 3 + Math.random() * 5; }
    }
    bolt = Math.max(0, bolt - dt * 4);
    updateFlakes(dt);
    updatePuffs(dt);
  }

  function emitPuffs(dt) {
    puffT -= dt;
    if (puffT > 0) return;
    puffT = 0.045;
    for (var s = -1; s <= 1; s += 2) {
      puffs.push({ x: px() + s * (HEAD_W * 0.4 + ARM * 0.55), y: py + HEAD_H * 0.34, vx: -60 - Math.random() * 40, vy: 70 + Math.random() * 50, life: 0.35, t: 0, r: 1.4 + Math.random() * 1.4 });
    }
    if (puffs.length > 60) puffs.splice(0, puffs.length - 60);
  }

  function updatePuffs(dt) {
    for (var i = puffs.length - 1; i >= 0; i--) {
      var p = puffs[i];
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.t > p.life) puffs.splice(i, 1);
    }
  }

  function updateFlakes(dt) {
    var wind = mode === 'play' ? speed() * 0.45 : 14;
    if (mode === 'landing') wind = landV * 0.45 + 10;
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.x -= (wind * f.z + 10) * dt;
      f.y += (22 + 30 * f.z) * dt;
      f.x += Math.sin(clock * 1.3 + f.ph) * 6 * dt;
      if (f.x < -5) f.x += viewW + 10;
      if (f.y > VH + groundU) { f.y = -5; f.x = Math.random() * viewW; }
    }
  }

  /* ------------------------------------------------------------------
     Drawing
     ------------------------------------------------------------------ */
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

  function render() {
    var sx = shake ? (Math.random() - 0.5) * shake * 9 : 0;
    var sy = shake ? (Math.random() - 0.5) * shake * 9 : 0;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = skyG;
    ctx.fillRect(0, 0, cw, ch);
    drawStars();
    drawMoon();
    if (bolt > 0) {
      ctx.fillStyle = 'rgba(190,200,235,' + (bolt * 0.16) + ')';
      ctx.fillRect(0, 0, cw, ch);
    }

    ctx.setTransform(dpr * k, 0, 0, dpr * k, 0, -camY * k * dpr);
    drawSkyline(farA, 0.1, '#0b0d12', 'rgba(245,197,24,0.2)');
    drawLandmarks();
    drawSkyline(farB, 0.28, '#101318', 'rgba(245,197,24,0.3)');

    ctx.setTransform(dpr * k, 0, 0, dpr * k, (-camX * k + sx) * dpr, (sy - camY * k) * dpr);
    drawAirport();
    if (worldA > 0.01) {
      ctx.globalAlpha = worldA;
      drawObstacles();
      drawExtras();
      ctx.globalAlpha = 1;
    }
    drawGround();
    drawPuffs();
    drawPlayer();

    ctx.setTransform(dpr * k, 0, 0, dpr * k, sx * dpr, sy * dpr);
    drawFlakes();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + (flash * 0.35) + ')';
      ctx.fillRect(0, 0, cw, ch);
    }
    if (mode !== 'intro') drawHud();
  }

  function drawStars() {
    var top = (ch - groundU * k) * 0.62;
    ctx.fillStyle = '#e9e6df';
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var x = ((s.x * cw * 1.5 - (camX + drift) * k * 0.02) % cw + cw) % cw;
      ctx.globalAlpha = 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(clock * 1.2 + s.tw));
      ctx.fillRect(x, s.y * top, s.s, s.s);
    }
    ctx.globalAlpha = 1;
  }

  function drawMoon() {
    var mx = cw * 0.82, my = (ch - groundU * k) * 0.36, r = Math.min(cw, ch) * 0.04 + 9;
    var g = ctx.createRadialGradient(mx, my, r * 0.6, mx, my, r * 4.5);
    g.addColorStop(0, 'rgba(233,230,223,0.16)');
    g.addColorStop(1, 'rgba(233,230,223,0)');
    ctx.fillStyle = g;
    ctx.fillRect(mx - r * 5, my - r * 5, r * 10, r * 10);
    ctx.fillStyle = '#e9e6df';
    ctx.beginPath(); ctx.arc(mx, my, r, 0, 6.2832); ctx.fill();
    ctx.fillStyle = 'rgba(141,137,127,0.28)';
    ctx.beginPath(); ctx.arc(mx - r * 0.3, my - r * 0.2, r * 0.22, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + r * 0.25, my + r * 0.3, r * 0.15, 0, 6.2832); ctx.fill();
  }

  function drawSkyline(L, f, color, win) {
    var off = (camX + drift) * f;
    var m = ((off % L.period) + L.period) % L.period;
    var bs = L.b;
    ctx.fillStyle = color;
    for (var rep = -m; rep < viewW; rep += L.period) {
      for (var i = 0; i < bs.length; i++) {
        var b = bs[i], x = rep + b.x;
        if (x > viewW || x + b.w < 0) continue;
        ctx.fillRect(x, VH - b.h, b.w + 0.6, b.h + 1);
        if (b.mast) ctx.fillRect(x + b.w / 2 - 1, VH - b.h - 16, 2, 16);
      }
    }
    ctx.fillStyle = win;
    for (rep = -m; rep < viewW; rep += L.period) {
      for (i = 0; i < bs.length; i++) {
        b = bs[i]; x = rep + b.x;
        if (x > viewW || x + b.w < 0) continue;
        for (var j = 0; j < b.wins.length; j += 2) ctx.fillRect(x + b.wins[j], VH - b.h + b.wins[j + 1], 3, 4);
      }
    }
  }

  /* Brno on the horizon in the last third: a cathedral with two needle spires and the castle on its hill. */
  function drawLandmarks() {
    var f = 0.28;
    var base = course.cps[2] * f + 300 - (camX + drift) * f;
    if (base > viewW + 40 || base < -900) return;
    ctx.fillStyle = '#151820';
    // cathedral hill
    ctx.beginPath();
    ctx.ellipse(base + 40, VH + 30, 150, 80, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(base - 10, VH - 96, 92, 50);
    ctx.beginPath();
    ctx.moveTo(base - 14, VH - 96); ctx.lineTo(base + 36, VH - 128); ctx.lineTo(base + 86, VH - 96);
    ctx.fill();
    for (var s = 0; s < 2; s++) {
      var tx = base + 40 + s * 30;
      ctx.fillRect(tx, VH - 170, 14, 80);
      ctx.beginPath();
      ctx.moveTo(tx - 1, VH - 170); ctx.lineTo(tx + 7, VH - 238); ctx.lineTo(tx + 15, VH - 170);
      ctx.fill();
    }
    // castle hill
    var cx = base + 430;
    ctx.beginPath();
    ctx.ellipse(cx, VH + 40, 230, 120, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(cx - 90, VH - 104, 180, 26);
    ctx.fillRect(cx - 18, VH - 134, 30, 32);
    ctx.fillStyle = 'rgba(245,197,24,0.45)';
    for (var w = 0; w < 9; w++) ctx.fillRect(cx - 80 + w * 19, VH - 96, 4, 5);
    ctx.fillRect(base + 4, VH - 84, 3, 6); ctx.fillRect(base + 20, VH - 84, 3, 6); ctx.fillRect(base + 60, VH - 84, 3, 6);
  }

  function drawObstacles() {
    var obs = course.obs, x1 = camX + viewW + 40;
    for (var i = obsIdx; i < obs.length; i++) {
      var ob = obs[i];
      if (ob.x > x1) break;
      if (ob.x + ob.w < camX - 40) continue;
      gap(ob);
      drawBottom(ob, gB);
      drawCloud(ob, gT);
    }
  }

  function drawCloud(ob, gt) {
    var x = ob.x, w = ob.w, R = w * 0.32, storm = ob.top === 'storm';
    var body = storm ? stormG : cloudG;
    // warm city glow on the underside
    ctx.fillStyle = storm ? '#3a3d48' : '#4d4943';
    puffRow(x, gt + 2.5, w, R);
    ctx.fillStyle = body;
    ctx.fillRect(x, -20, w, gt - R + 20);
    puffRow(x, gt, w, R);
    // a few bumps up the sides so it reads as a cloud, not a pillar
    ctx.beginPath();
    for (var y = gt - R * 2.4, n = 0; y > -R; y -= R * 1.7, n++) {
      var side = n % 2 ? x + w - 2 : x + 2;
      ctx.moveTo(side + R * 0.75, y);
      ctx.arc(side, y, R * 0.75, 0, 6.2832);
    }
    ctx.fill();
  }

  function puffRow(x, gt, w, R) {
    ctx.beginPath();
    ctx.arc(x + w * 0.2, gt - R * 0.92, R * 0.92, 0, 6.2832);
    ctx.moveTo(x + w * 0.5 + R, gt - R);
    ctx.arc(x + w * 0.5, gt - R, R, 0, 6.2832);
    ctx.moveTo(x + w * 0.8 + R * 0.92, gt - R * 0.92);
    ctx.arc(x + w * 0.8, gt - R * 0.92, R * 0.92, 0, 6.2832);
    ctx.moveTo(x - 4 + R * 0.8, gt - R * 1.6);
    ctx.arc(x - 4, gt - R * 1.6, R * 0.8, 0, 6.2832);
    ctx.moveTo(x + w + 4 + R * 0.85, gt - R * 1.5);
    ctx.arc(x + w + 4, gt - R * 1.5, R * 0.85, 0, 6.2832);
    ctx.fill();
  }

  function drawBottom(ob, gb) {
    var x = ob.x, w = ob.w, blink = (clock * 1.4 + ob.seed % 7) % 2 < 1;
    if (ob.bottom === 'tower') {
      var tx = x + w * 0.16, tw = w * 0.68;
      ctx.fillStyle = '#252a33';
      ctx.fillRect(tx, gb, tw, VH - gb + 2);
      ctx.fillStyle = '#353b46';
      ctx.fillRect(tx, gb, 3, VH - gb);
      ctx.fillStyle = '#313742';
      for (var y = gb + 22; y < VH; y += 30) ctx.fillRect(tx, y, tw, 3);
      ctx.fillStyle = '#d7dbe2';
      rr(tx - 2, gb - 3, tw + 4, 6, 3); ctx.fill();
      ctx.fillStyle = blink ? '#ff4a3d' : '#7a2620';
      for (y = gb + 10; y < VH - 20; y += 60) { ctx.fillRect(tx + 3, y, 4, 4); ctx.fillRect(tx + tw - 7, y, 4, 4); }
      return;
    }
    if (ob.bottom === 'spire') {
      var by = gb + SPIRE;
      ctx.fillStyle = '#262b34';
      ctx.fillRect(x, by, w, VH - by + 2);
      ctx.fillStyle = '#353b46';
      ctx.fillRect(x, by, 3, VH - by);
      ctx.fillStyle = '#2f3540';
      ctx.beginPath();
      ctx.moveTo(x + w * 0.3, by); ctx.lineTo(x + w * 0.5, gb); ctx.lineTo(x + w * 0.7, by);
      ctx.fill();
      ctx.fillRect(x + w * 0.3, by - 2, w * 0.4, 4);
      ctx.fillStyle = '#f5c518';
      ctx.fillRect(x + w * 0.5 - 1.5, gb - 3, 3, 5);
      ctx.fillStyle = '#d7dbe2';
      rr(x - 2, by - 3, w + 4, 6, 3); ctx.fill();
      // tall lit windows
      ctx.fillStyle = 'rgba(255,214,120,0.75)';
      for (var wy = by + 18; wy < VH - 30; wy += 46) {
        rr(x + w * 0.22, wy, 6, 20, [3, 3, 0, 0]); ctx.fill();
        rr(x + w * 0.66, wy, 6, 20, [3, 3, 0, 0]); ctx.fill();
      }
      return;
    }
    ctx.fillStyle = '#232831';
    ctx.fillRect(x, gb, w, VH - gb + 2);
    ctx.fillStyle = '#343a45';
    ctx.fillRect(x, gb, 4, VH - gb);
    var cols = Math.max(2, Math.floor((w - 10) / 11));
    var cw2 = (w - 10) / cols;
    for (var r = 0, y2 = gb + 14; y2 < VH - 8; r++, y2 += 15) {
      for (var c = 0; c < cols; c++) {
        var hsh = hash(ob.seed, r, c);
        ctx.fillStyle = hsh < 0.3 ? '#f5c518' : hsh < 0.4 ? '#ffdf8a' : '#161a20';
        ctx.fillRect(x + 6 + c * cw2 + 1, y2, cw2 - 4, 7);
      }
    }
    ctx.fillStyle = '#d7dbe2';
    rr(x - 2, gb - 3, w + 4, 7, 3); ctx.fill();
    ctx.fillStyle = blink ? '#ff4a3d' : '#7a2620';
    ctx.fillRect(x + 3, gb + 5, 4, 4);
    ctx.fillRect(x + w - 7, gb + 5, 4, 4);
  }

  function drawExtras() {
    var ex = course.extras;
    for (var i = 0; i < ex.length; i++) {
      var e = ex[i];
      if (e.x < camX - 60 || e.x > camX + viewW + 60) continue;
      var y = bobOf(e);
      if (e.kind === 'bird') drawBird(e.x, y, e.ph0);
      else drawBalloon(e.x, y, e.r);
    }
  }

  function drawBird(x, y, ph) {
    var f = Math.sin(clock * 11 + ph);
    ctx.strokeStyle = '#d9dce2';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 15, y - 4 - f * 9);
    ctx.quadraticCurveTo(x - 7, y - 8 - f * 4, x, y);
    ctx.quadraticCurveTo(x + 7, y - 8 - f * 4, x + 15, y - 4 - f * 9);
    ctx.stroke();
    ctx.fillStyle = '#d9dce2';
    ctx.beginPath(); ctx.ellipse(x, y + 1, 7, 4, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#f5c518';
    ctx.beginPath(); ctx.moveTo(x - 7, y); ctx.lineTo(x - 12, y + 2); ctx.lineTo(x - 7, y + 3); ctx.fill();
    ctx.fillStyle = '#111214';
    ctx.fillRect(x - 5, y - 1, 2, 2);
  }

  function drawBalloon(x, y, r) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 1.12, 0, 0, 6.2832);
    ctx.fillStyle = '#f5c518';
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = '#b8352a';
    for (var s = -2; s <= 2; s += 2) {
      ctx.beginPath();
      ctx.ellipse(x + s * r * 0.36, y, r * 0.16, r * 1.2, 0, 0, 6.2832);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(x + r * 0.55, y + r * 0.1, r * 0.6, r * 1.2, 0, 0, 6.2832); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#6a5a48';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.55, y + r * 0.9); ctx.lineTo(x - 7, y + r + 7);
    ctx.moveTo(x + r * 0.55, y + r * 0.9); ctx.lineTo(x + 7, y + r + 7);
    ctx.stroke();
    var fl = 4 + Math.sin(clock * 20) * 2;
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath(); ctx.moveTo(x - 3, y + r + 7); ctx.lineTo(x, y + r + 7 - fl - 4); ctx.lineTo(x + 3, y + r + 7); ctx.fill();
    ctx.fillStyle = '#7a5332';
    ctx.fillRect(x - 8, y + r + 7, 16, 11);
    ctx.fillStyle = '#5c3d24';
    ctx.fillRect(x - 8, y + r + 7, 16, 2);
  }

  function drawGround() {
    var x0 = camX - 20, x1 = camX + viewW + 20, gh = groundU + camY + 4;
    var snow = groundU * 0.4, rw = course.runway;
    ctx.fillStyle = '#c3c7ce';
    ctx.fillRect(x0, VH, x1 - x0, snow);
    ctx.fillStyle = '#e2e5ea';
    ctx.fillRect(x0, VH, x1 - x0, 2.5);
    ctx.fillStyle = '#17181c';
    ctx.fillRect(x0, VH + snow, Math.max(0, Math.min(x1, rw) - x0), gh);
    if (x1 > rw) {
      ctx.fillStyle = '#2a2d33';
      ctx.fillRect(Math.max(x0, rw), VH + snow, x1 - Math.max(x0, rw), gh);
    }
    var mid = VH + snow + (groundU - snow) * 0.45;
    for (var d = Math.floor(x0 / 64) * 64; d < x1; d += 64) {
      if (d >= rw) { ctx.fillStyle = '#e9e6df'; ctx.fillRect(d, mid, 38, 3); }
      else { ctx.fillStyle = '#f5c518'; ctx.fillRect(d, mid, 24, 3); }
    }
    // street lamps along the road, runway lights on the runway
    for (var l = Math.floor(x0 / 140) * 140; l < x1; l += 140) {
      if (l >= rw) continue;
      lampGlow(l, VH + snow - 1, 'rgba(255,214,120,', 1);
    }
    if (x1 > rw) {
      var seq = Math.floor(clock * 12) % 8;
      for (var q = Math.max(rw, Math.floor(x0 / 36) * 36); q < x1; q += 36) {
        var on = q < course.tx - 400 && Math.floor(q / 36) % 8 === seq;
        lampGlow(q, VH + snow - 1, on ? 'rgba(255,255,255,' : 'rgba(245,197,24,', on ? 1.6 : 0.8);
      }
    }
  }

  function lampGlow(x, y, rgba, s) {
    ctx.fillStyle = rgba + '0.22)';
    ctx.beginPath(); ctx.arc(x, y, 6 * s, 0, 6.2832); ctx.fill();
    ctx.fillStyle = rgba + '1)';
    ctx.beginPath(); ctx.arc(x, y, 1.8 * s, 0, 6.2832); ctx.fill();
  }

  function drawAirport() {
    var tx = course.tx;
    if (camX + viewW < tx - 260) return;
    var W = 560, H = 132;
    // control tower to the right of the terminal
    var cx = tx + W + 70;
    ctx.fillStyle = '#20242b';
    ctx.fillRect(cx, VH - 210, 26, 210);
    ctx.fillStyle = '#2a2f37';
    ctx.fillRect(cx - 16, VH - 248, 58, 38);
    ctx.fillStyle = 'rgba(245,197,24,0.55)';
    ctx.fillRect(cx - 12, VH - 242, 50, 18);
    ctx.fillStyle = '#1b1e24';
    ctx.fillRect(cx - 20, VH - 252, 66, 6);
    ctx.fillRect(cx + 12, VH - 272, 2, 20);
    ctx.fillStyle = Math.floor(clock * 1.4) % 2 ? '#ff4a3d' : '#7a2620';
    ctx.fillRect(cx + 11, VH - 276, 4, 4);
    // terminal
    ctx.fillStyle = '#1f232a';
    ctx.fillRect(tx, VH - H, W, H + 2);
    ctx.fillStyle = '#2c3139';
    ctx.fillRect(tx - 10, VH - H - 10, W + 20, 11);
    for (var gx = tx + 12; gx < tx + W - 20; gx += 26) {
      for (var gy = VH - H + 16; gy < VH - 12; gy += 30) {
        var hsh = hash(gx | 0, gy | 0, 7);
        ctx.fillStyle = hsh < 0.25 ? 'rgba(245,197,24,0.7)' : 'rgba(245,197,24,0.16)';
        ctx.fillRect(gx, gy, 22, 24);
      }
    }
    ctx.fillStyle = '#ffe7a3';
    ctx.fillRect(tx + 96, VH - 40, 34, 40);
    ctx.fillStyle = '#1f232a';
    ctx.fillRect(tx + 112, VH - 40, 2, 40);
    // the departures-board sign on the roof
    flapSign('LETISKO BRNO', tx + 6, VH - H - 42, 12, 19);
    // a plane waiting at the gate
    drawJet(tx + W - 150, VH - 26);
  }

  function flapSign(text, x, y, w, h) {
    ctx.fillStyle = '#0d0e10';
    ctx.fillRect(x - 4, y - 4, text.length * (w + 1.5) + 6.5, h + 8);
    ctx.font = '700 ' + Math.round(h * 0.86) + 'px "Barlow Condensed", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = 0; i < text.length; i++) {
      var cx = x + i * (w + 1.5);
      ctx.fillStyle = '#26282c';
      ctx.fillRect(cx, y, w, h);
      ctx.fillStyle = '#f5c518';
      if (text[i] !== ' ') ctx.fillText(text[i], cx + w / 2, y + h / 2 + 1);
      ctx.fillStyle = '#060707';
      ctx.fillRect(cx, y + h / 2 - 0.5, w, 1);
    }
  }

  function drawJet(x, y) {
    ctx.fillStyle = '#d9d6cf';
    rr(x - 90, y - 14, 180, 26, 13); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 80, y - 10); ctx.lineTo(x - 104, y - 52); ctx.lineTo(x - 84, y - 52); ctx.lineTo(x - 52, y - 12);
    ctx.fill();
    ctx.fillStyle = '#b9b5ab';
    ctx.beginPath();
    ctx.moveTo(x - 10, y + 4); ctx.lineTo(x + 34, y + 4); ctx.lineTo(x - 16, y + 24); ctx.lineTo(x - 40, y + 24);
    ctx.fill();
    ctx.fillStyle = '#f5c518';
    for (var i = 0; i < 11; i++) ctx.fillRect(x - 60 + i * 12, y - 6, 5, 6);
    ctx.fillStyle = '#26282c';
    rr(x + 66, y - 8, 14, 9, 3); ctx.fill();
    ctx.fillStyle = '#1b1e24';
    ctx.fillRect(x - 40, y + 12, 3, 12); ctx.fillRect(x + 50, y + 12, 3, 12);
  }

  function drawPuffs() {
    ctx.fillStyle = '#e9e6df';
    for (var i = 0; i < puffs.length; i++) {
      var p = puffs[i], a = 1 - p.t / p.life;
      ctx.globalAlpha = a * 0.55;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1 + p.t), 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPlayer() {
    if (!head.complete || !armImg.complete) return;
    var x = px(), y = py;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt + (mode === 'crash' || mode === 'dead' ? spin : 0));
    for (var s = -1; s <= 1; s += 2) {
      ctx.save();
      ctx.translate(s * HEAD_W * 0.4, HEAD_H * 0.2);
      ctx.scale(s, 1);
      ctx.rotate((armA + (s < 0 ? Math.sin(clock * 9) * 3 : 0)) * Math.PI / 180);
      ctx.drawImage(armImg, -0.03 * ARM, -0.75 * ARM, ARM, ARM);
      ctx.restore();
    }
    ctx.drawImage(head, -HEAD_W / 2, -HEAD_H / 2, HEAD_W, HEAD_H);
    ctx.restore();
  }

  function drawFlakes() {
    ctx.fillStyle = '#e9e6df';
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      ctx.globalAlpha = 0.35 + f.z * 0.5;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * 0.55, 0, 6.2832);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawHud() {
    var y = safeTop + 12, l = 16, r = cw - 16, w = r - l;
    ctx.fillStyle = shadeG;
    ctx.fillRect(0, 0, cw, safeTop + 64);
    var end = course.land, prog = clamp(px() / end, 0, 1);
    if (mode === 'landing' || mode === 'arrived' || mode === 'won') prog = 1;
    ctx.font = '700 14px "Barlow Condensed", "Arial Narrow", sans-serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '1.5px';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#b9b5ab';
    ctx.fillText(auto ? 'AUTOPILOT' : easy ? 'ĽAHŠÍ REŽIM' : 'LET NA LETISKO', l, y + 11);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f5c518';
    ctx.fillText('BRNO · BRQ', r, y + 11);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    var ty = y + 21;
    ctx.fillStyle = '#2a2d31';
    rr(l, ty, w, 4, 2); ctx.fill();
    ctx.fillStyle = '#f5c518';
    rr(l, ty, Math.max(4, w * prog), 4, 2); ctx.fill();
    for (var c = 1; c < course.cps.length; c++) {
      var cxp = l + w * clamp(course.cps[c] / end, 0, 1);
      ctx.fillStyle = cp >= c ? '#f5c518' : '#5a5e66';
      ctx.fillRect(cxp - 1.5, ty - 4, 3, 12);
    }
    ctx.beginPath();
    ctx.arc(l + w * prog, ty + 2, 6.5, 0, 6.2832);
    ctx.fillStyle = '#f5c518';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#111214';
    ctx.stroke();
  }

  /* ------------------------------------------------------------------
     Loop
     ------------------------------------------------------------------ */
  function frame(now) {
    raf = requestAnimationFrame(frame);
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    acc += dt * timeScale;
    var n = 0;
    while (acc >= STEP && n < 60) { update(STEP); acc -= STEP; n++; }
    if (n >= 60) acc = 0;
    render();
  }

  var toastEl = null, toastTimer = 0;
  function toast(text) {
    if (!toastEl || !text) return;
    toastEl.textContent = text;
    toastEl.classList.remove('is-on');
    void toastEl.offsetWidth;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 2600);
  }

  /* ------------------------------------------------------------------
     Input
     ------------------------------------------------------------------ */
  function recount() {
    var n = 0;
    for (var id in pointers) if (pointers[id]) n++;
    holding = n > 0 || keyHold;
  }

  function isUi(t) { return t && t.closest && t.closest('button, a, .g-sheet, .g-start'); }

  function onDown(e) {
    if (isUi(e.target)) return;
    if (e.cancelable) e.preventDefault();
    pointers[e.pointerId] = true;
    recount();
    if (mode === 'ready') go();
  }
  function onUp(e) { delete pointers[e.pointerId]; recount(); }
  function onKey(e) {
    var isFly = e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW';
    if (!isFly) return;
    if (mode !== 'play' && mode !== 'ready') return;
    if (isUi(e.target) && mode !== 'play') return;
    e.preventDefault();
    keyHold = e.type === 'keydown';
    recount();
    if (keyHold && mode === 'ready') go();
  }
  function onHide() {
    pointers = {}; keyHold = false; recount();
    if (document.hidden && mode === 'play') { setMode('ready'); vy = 0; }
  }
  function onBlur() {
    pointers = {}; keyHold = false; recount();
    if (mode === 'play') { setMode('ready'); vy = 0; }
  }
  function onTouch(e) { if (!isUi(e.target) && e.cancelable) e.preventDefault(); }
  function noMenu(e) { e.preventDefault(); }

  /* ------------------------------------------------------------------
     Public
     ------------------------------------------------------------------ */
  window.Flight = {
    mount: function (opts) {
      o = opts;
      rootEl = opts.root;
      cv = opts.canvas;
      ctx = cv.getContext('2d');
      toastEl = opts.toast;
      course = buildCourse();
      farA = makeSkyline(11, 1500, 40, 90, 110, 250, 0.05);
      farB = makeSkyline(29, 1100, 26, 60, 50, 150, 0.09);
      var r = mulberry(5);
      stars = [];
      for (var i = 0; i < 70; i++) stars.push({ x: r(), y: r(), s: 1 + r() * 1.3, tw: r() * 6.28 });
      flakes = [];
      for (i = 0; i < 70; i++) flakes.push({ x: r() * 1200, y: r() * 760, z: r(), r: 1.4 + r() * 2.4, ph: r() * 6.28 });
      cp = clamp(opts.cp | 0, 0, course.cps.length - 1);
      easy = !!opts.easy;
      crashes = opts.crashes | 0;
      auto = !!opts.auto;
      timeScale = opts.timeScale || 1;
      head.src = opts.head;
      armImg.src = opts.arm;
      setMode('intro');
      resize();
      placeAt(cp, false);
      psx = psxT;
      for (i = 0; i < flakes.length; i++) flakes[i].x = flakes[i].x % Math.max(1, viewW);

      rootEl.addEventListener('pointerdown', onDown);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
      rootEl.addEventListener('touchstart', onTouch, { passive: false });
      rootEl.addEventListener('contextmenu', noMenu);
      window.addEventListener('keydown', onKey);
      window.addEventListener('keyup', onKey);
      window.addEventListener('resize', resize);
      window.addEventListener('blur', onBlur);
      document.addEventListener('visibilitychange', onHide);
      if (document.fonts && document.fonts.load) document.fonts.load('700 14px "Barlow Condensed"');
      last = 0;
      raf = requestAnimationFrame(frame);
      if (opts.debug) {
        opts.debug.state = function () {
          return { mode: mode, x: px(), y: py, cp: cp, crashes: crashes, easy: easy, auto: auto, land: course.land, cps: course.cps.slice(), what: crashWhat, k: k, viewW: viewW };
        };
      }
      return { cp: cp, checkpoints: course.cps.length - 1 };
    },
    begin: begin,
    retry: retry,
    why: function () { return WHY[crashWhat] || ''; },
    head: function () { return HEADS[(crashes - 1) % HEADS.length] || HEADS[0]; },
    state: function () { return { cp: cp, crashes: crashes, easy: easy, auto: auto }; },
    setEasy: function (v) {
      easy = !!v;
      if (easy) toast('Ľahší režim · väčšie medzery');
      if (o.onSave) o.onSave({ cp: cp, easy: easy, crashes: crashes });
    },
    setAuto: function (v) { auto = !!v; if (auto) toast('Autopilot letí za teba'); },
    unmount: function () {
      cancelAnimationFrame(raf);
      rootEl.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      rootEl.removeEventListener('touchstart', onTouch);
      rootEl.removeEventListener('contextmenu', noMenu);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('resize', resize);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onHide);
    }
  };
})();
