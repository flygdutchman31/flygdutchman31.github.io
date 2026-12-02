/* ============================================================
   Ardy Gancio — Lab
   Satu loop requestAnimationFrame, waktu berbasis delta (bukan
   jumlah frame), dan hanya transform yang disentuh per frame —
   supaya tetap mulus di layar 60 Hz maupun 120 Hz.
   ============================================================ */

(function () {
  'use strict';

  /* ---------------- Elemen ---------------- */

  var skyCanvas = document.getElementById('skyCanvas');
  var floorCanvas = document.getElementById('floorCanvas');
  var sctx = skyCanvas.getContext('2d');

  var sessionEl = document.getElementById('session');
  var holdBtn = document.getElementById('hold');
  var holdText = document.getElementById('holdText');
  var holdFill = document.getElementById('holdFill');
  var menuTrigger = document.getElementById('menuTrigger');
  var globeBtn = document.getElementById('globe');
  var indexEl = document.getElementById('index');
  var leaveBtn = document.getElementById('leave');
  var gateEl = document.getElementById('gate');

  // Isi lab tidak bisa dijangkau (tab/klik) sebelum gerbang dibuka.
  indexEl.inert = true;

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- Ukuran ---------------- */

  var DPR = Math.min(window.devicePixelRatio || 1, 2);
  var W = 0;
  var H = 0;

  /* ---------------- Identitas sesi ---------------- */

  function hexPair(len) {
    var out = '';
    var chars = '0123456789ABCDEF';
    for (var i = 0; i < len; i++) {
      out += chars.charAt((Math.random() * 16) | 0);
    }
    return out;
  }

  sessionEl.textContent = 'SESSION 0X' + hexPair(4) + '-' + hexPair(2);

  /* ---------------- Bintang ---------------- */

  var stars = [];

  function buildStars() {
    stars.length = 0;
    var count = Math.round(Math.min(230, (W * H) / 7000));

    for (var i = 0; i < count; i++) {
      stars.push({
        x: Math.random(),
        y: Math.pow(Math.random(), 1.4) * 0.6,
        s: Math.random() < 0.09 ? 2 : 1,
        a: 0.12 + Math.random() * 0.55,
        ph: Math.random() * Math.PI * 2,
        sp: 0.5 + Math.random() * 1.4
      });
    }
  }

  /* ---------------- Titik kubus ---------------- */

  var CUBE_N = 9;
  var cube = [];

  (function buildCube() {
    var half = 0.5;
    var denom = CUBE_N - 1;
    var seen = Object.create(null);
    var axis, side, i, j, ix, iy, iz, key;

    for (axis = 0; axis < 3; axis++) {
      for (side = 0; side < 2; side++) {
        var fixedIdx = side ? denom : 0;

        for (i = 0; i < CUBE_N; i++) {
          for (j = 0; j < CUBE_N; j++) {
            if (axis === 0) { ix = fixedIdx; iy = i; iz = j; }
            else if (axis === 1) { ix = i; iy = fixedIdx; iz = j; }
            else { ix = i; iy = j; iz = fixedIdx; }

            key = ix + '|' + iy + '|' + iz;
            if (seen[key]) { continue; }
            seen[key] = 1;

            cube.push({
              x: -half + (2 * half * ix) / denom,
              y: -half + (2 * half * iy) / denom,
              z: -half + (2 * half * iz) / denom,
              ph: Math.random() * Math.PI * 2,
              sp: 0.7 + Math.random() * 1.1
            });
          }
        }
      }
    }
  })();

  /* ---------------- Lantai (digambar sekali per ukuran) ---------------- */

  function drawFloor() {
    var cw = Math.max(1, Math.round(W * DPR));
    var ch = Math.max(1, Math.round(H * DPR));

    floorCanvas.width = cw;
    floorCanvas.height = ch;

    var ctx = floorCanvas.getContext('2d');
    ctx.clearRect(0, 0, cw, ch);

    var horizon = ch * 0.63;
    var focal = ch - horizon;
    var cx = cw / 2;
    var gapNear = 26 * DPR;   // jarak antar titik pada kedalaman 1
    var rows = 130;
    var dNear = 1;
    var dFar = 52;

    for (var i = 0; i < rows; i++) {
      var d = dNear * Math.pow(dFar / dNear, i / (rows - 1));
      var gap = gapNear / d;
      if (gap < 4.5 * DPR) { continue; }

      var y = horizon + focal / d;
      var near = 1 / d;
      var dot = Math.max(1, Math.round((0.85 + 1.15 * near) * DPR));
      var alpha = 0.04 + 0.26 * Math.pow(near, 0.55);

      ctx.fillStyle = 'rgba(255,255,255,' + alpha.toFixed(3) + ')';

      var cols = Math.ceil(cw / gap) + 2;
      var startX = cx - (cols / 2) * gap;

      for (var c = 0; c < cols; c++) {
        ctx.fillRect(startX + c * gap, y, dot, dot);
      }
    }

    // Redam ke arah horizon dan ke tepi kiri-kanan.
    ctx.globalCompositeOperation = 'destination-out';

    var gv = ctx.createLinearGradient(0, horizon, 0, horizon + (ch - horizon) * 0.5);
    gv.addColorStop(0, 'rgba(0,0,0,1)');
    gv.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gv;
    ctx.fillRect(0, horizon, cw, ch - horizon);

    var gh = ctx.createLinearGradient(0, 0, cw, 0);
    gh.addColorStop(0, 'rgba(0,0,0,0.9)');
    gh.addColorStop(0.26, 'rgba(0,0,0,0)');
    gh.addColorStop(0.74, 'rgba(0,0,0,0)');
    gh.addColorStop(1, 'rgba(0,0,0,0.9)');
    ctx.fillStyle = gh;
    ctx.fillRect(0, horizon, cw, ch - horizon);

    ctx.globalCompositeOperation = 'source-over';

    // Garis-garis panjang yang menuju satu titik hilang.
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = Math.max(1, DPR * 0.8);
    var vx = cx * 0.92;
    var spread = [-0.18, 0.2, 0.66, 1.14];

    for (var k = 0; k < spread.length; k++) {
      ctx.beginPath();
      ctx.moveTo(cw * spread[k], ch);
      ctx.lineTo(vx, horizon);
      ctx.stroke();
    }
  }

  /* ---------------- Langit: bintang + kubus ---------------- */

  var BUCKETS = 8;
  var buckets = [];
  for (var b = 0; b < BUCKETS; b++) { buckets.push([]); }

  var bootP = 0;        // animasi masuk halaman
  var enterP = 0;       // 0 = di gerbang, 1 = di dalam lab
  var enterTarget = 0;

  function drawSky(t) {
    var cw = skyCanvas.width;
    var ch = skyCanvas.height;
    if (!cw || !ch) { return; }

    sctx.clearRect(0, 0, cw, ch);

    var i, b, arr;
    for (b = 0; b < BUCKETS; b++) { buckets[b].length = 0; }

    // --- Bintang ---
    var starMul = bootP * (1 - enterP * 0.85);
    for (i = 0; i < stars.length; i++) {
      var st = stars[i];
      var sa = st.a * (0.55 + 0.45 * Math.sin(t * st.sp + st.ph)) * starMul;
      if (sa <= 0.012) { continue; }
      b = Math.min(BUCKETS - 1, (sa * BUCKETS) | 0);
      buckets[b].push(st.x * cw, st.y * ch, st.s * DPR);
    }

    // --- Kubus ---
    var cubeMul = bootP * (1 - enterP);
    if (cubeMul > 0.01) {
      var cx = cw / 2;
      var cy = ch * 0.45;
      var size = Math.min(cw, ch) * 0.13 * (1 + enterP * 1.9);
      var yaw = t * 0.26;
      var pitch = 0.52 + Math.sin(t * 0.34) * 0.16;
      var cosY = Math.cos(yaw);
      var sinY = Math.sin(yaw);
      var cosP = Math.cos(pitch);
      var sinP = Math.sin(pitch);
      var dist = 2.6;
      var dotSize = Math.max(1, Math.round(1.15 * DPR));

      for (i = 0; i < cube.length; i++) {
        var p = cube[i];

        var x1 = p.x * cosY + p.z * sinY;
        var z1 = -p.x * sinY + p.z * cosY;
        var y1 = p.y * cosP - z1 * sinP;
        var z2 = p.y * sinP + z1 * cosP;

        var persp = dist / (dist + z2);
        var depth = (persp - 0.75) / 0.75;
        var twinkle = 0.72 + 0.28 * Math.sin(t * p.sp + p.ph);
        var ca = (0.18 + 0.62 * depth) * twinkle * cubeMul;
        if (ca <= 0.012) { continue; }

        b = Math.min(BUCKETS - 1, (ca * BUCKETS) | 0);
        buckets[b].push(
          cx + x1 * size * persp,
          cy + y1 * size * persp,
          dotSize
        );
      }
    }

    // --- Gambar per tingkat kecerahan (sedikit operasi, bukan per titik) ---
    for (b = 0; b < BUCKETS; b++) {
      arr = buckets[b];
      if (!arr.length) { continue; }
      sctx.fillStyle = 'rgba(255,255,255,' + (((b + 1) / BUCKETS) * 0.92).toFixed(2) + ')';
      for (i = 0; i < arr.length; i += 3) {
        sctx.fillRect(arr[i], arr[i + 1], arr[i + 2], arr[i + 2]);
      }
    }
  }

  /* ---------------- Tahan untuk masuk ---------------- */

  var HOLD_MS = 1150;
  var HOLD_DECAY_MS = 380;

  var holding = false;
  var holdP = 0;
  var holdShown = -1;
  var holdStartAt = 0;
  var entered = false;

  function updateHold(dt) {
    if (entered) {
      if (holdShown !== 0) {
        holdShown = 0;
        holdFill.style.transform = 'scaleX(0)';
      }
      return;
    }

    holdP += holding ? (dt * 1000) / HOLD_MS : -(dt * 1000) / HOLD_DECAY_MS;
    if (holdP < 0) { holdP = 0; }
    if (holdP > 1) { holdP = 1; }

    if (holdP !== holdShown) {
      holdShown = holdP;
      holdFill.style.transform = 'scaleX(' + holdP.toFixed(3) + ')';
    }

    if (holding && holdP >= 1) { enter(); }
  }

  function startHold() {
    if (entered) { return; }
    // Tanpa gerak, tahan lama tidak masuk akal: satu tekan langsung masuk.
    if (reduceMotion) { enter(); return; }
    holding = true;
    holdBtn.classList.add('is-holding');
  }

  function stopHold() {
    holding = false;
    holdBtn.classList.remove('is-holding');
  }

  function enter() {
    if (entered) { return; }
    entered = true;
    holding = false;
    holdBtn.classList.remove('is-holding');
    enterTarget = 1;

    document.body.classList.add('is-entered');
    menuTrigger.setAttribute('aria-expanded', 'true');
    indexEl.setAttribute('aria-hidden', 'false');
    indexEl.inert = false;
    if (gateEl) { gateEl.inert = true; }

    try {
      leaveBtn.focus({ preventScroll: true });
    } catch (err) {
      leaveBtn.focus();
    }
  }

  function leave() {
    if (!entered) { return; }
    entered = false;
    enterTarget = 0;

    document.body.classList.remove('is-entered');
    menuTrigger.setAttribute('aria-expanded', 'false');
    indexEl.setAttribute('aria-hidden', 'true');
    indexEl.inert = true;
    if (gateEl) { gateEl.inert = false; }

    try {
      holdBtn.focus({ preventScroll: true });
    } catch (err) {
      holdBtn.focus();
    }
  }

  holdBtn.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    holdStartAt = performance.now();
    startHold();
  });

  // Ketukan singkat (bukan tahan) tetap membuka pintu, supaya tidak ada
  // pengunjung yang tertahan di gerbang hanya karena tidak tahu caranya.
  window.addEventListener('pointerup', function () {
    if (!entered && holding && performance.now() - holdStartAt < 300) {
      enter();
      return;
    }
    stopHold();
  });

  window.addEventListener('pointercancel', stopHold);
  window.addEventListener('blur', stopHold);

  holdBtn.addEventListener('keydown', function (e) {
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'Spacebar') {
      e.preventDefault();
      if (!e.repeat) { enter(); }
    }
  });

  holdBtn.addEventListener('keyup', function (e) {
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'Spacebar') {
      e.preventDefault();
      stopHold();
    }
  });

  menuTrigger.addEventListener('click', function () {
    if (entered) { leave(); } else { enter(); }
  });

  // Klik dari pembaca layar atau papan ketik (tanpa pointer) tetap bisa masuk.
  holdBtn.addEventListener('click', function (e) {
    if (e.detail === 0) { enter(); }
  });

  leaveBtn.addEventListener('click', leave);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && entered) { leave(); }
  });

  /* ---------------- Label dengan animasi acak huruf ---------------- */

  var LABEL_EN = 'HOLD TO ENTER THE LAB';
  var LABEL_ID = 'TAHAN UNTUK MASUK';
  var GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+*#%&';
  var labelGen = 0;

  function animateLabel(target, ms) {
    var node = holdText.firstChild;
    if (!node || !node.nodeValue) { return; }

    var gen = ++labelGen;
    var start = 0;
    var len = target.length;

    function tick(now) {
      if (gen !== labelGen) { return; }
      if (!start) { start = now; }
      var p = Math.min(1, (now - start) / ms);
      var reveal = Math.floor(p * (len + 4));
      var text = '';

      for (var i = 0; i < len; i++) {
        var ch = target.charAt(i);
        if (i < reveal || p >= 1) {
          text += ch;
        } else if (ch === ' ') {
          text += ' ';
        } else {
          text += GLYPHS.charAt((Math.random() * GLYPHS.length) | 0);
        }
      }

      node.nodeValue = text;

      if (p < 1) {
        requestAnimationFrame(tick);
      } else {
        node.nodeValue = target;
      }
    }

    requestAnimationFrame(tick);
  }

  var lang = 'en';

  globeBtn.addEventListener('click', function () {
    lang = lang === 'en' ? 'id' : 'en';
    animateLabel(lang === 'en' ? LABEL_EN : LABEL_ID, 520);
    globeBtn.setAttribute(
      'aria-label',
      lang === 'en' ? 'Ubah bahasa ke Indonesia' : 'Switch language to English'
    );
  });

  /* ---------------- Loop ---------------- */

  var rafId = 0;
  var last = 0;
  var elapsed = 0;

  function frame(now) {
    if (!last) { last = now; }
    var dt = (now - last) / 1000;
    last = now;
    if (dt > 0.05) { dt = 0.05; }
    elapsed += dt;

    if (bootP < 1) {
      bootP += dt / 1.1;
      if (bootP > 1) { bootP = 1; }
    }

    if (enterP !== enterTarget) {
      enterP += (enterTarget - enterP) * Math.min(1, dt * 7);
      if (Math.abs(enterTarget - enterP) < 0.002) { enterP = enterTarget; }
    }

    updateHold(dt);
    drawSky(elapsed);

    rafId = requestAnimationFrame(frame);
  }

  function start() {
    if (rafId) { return; }
    last = 0;
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    if (!rafId) { return; }
    cancelAnimationFrame(rafId);
    rafId = 0;
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stop();
    } else {
      start();
    }
  });

  /* ---------------- Ukuran layar ---------------- */

  var resizeTimer = 0;

  function applySize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;

    skyCanvas.width = Math.max(1, Math.round(W * DPR));
    skyCanvas.height = Math.max(1, Math.round(H * DPR));

    buildStars();
    drawFloor();
  }

  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applySize, 150);
  });

  window.addEventListener('orientationchange', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applySize, 300);
  });

  /* ---------------- Mulai ---------------- */

  applySize();
  animateLabel(LABEL_EN, 900);

  if (reduceMotion) {
    // Tanpa gerak: satu bingkai statis saja, tanpa loop.
    bootP = 1;
    drawSky(0);
  } else {
    start();
  }
})();
