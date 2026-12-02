/* ============================================================
   Ardy Gancio — 侍
   Katana 3D digambar sendiri di canvas: geometri sekali di awal,
   lalu tiap bingkai hanya memutar titik, memproyeksikan, dan
   menyapu garisnya per tingkat kedalaman. Waktu berbasis delta,
   jadi kecepatannya sama di 60 Hz maupun 120 Hz.
   ============================================================ */

(function () {
  'use strict';

  /* ---------------- Elemen ---------------- */

  var canvas = document.getElementById('sceneCanvas');
  var ctx = canvas.getContext('2d');

  var sessionEl = document.getElementById('session');
  var sealBtn = document.getElementById('hold');
  var holdText = document.getElementById('holdText');
  var holdFill = document.getElementById('holdFill');
  var menuTrigger = document.getElementById('menuTrigger');
  var indexEl = document.getElementById('index');
  var leaveBtn = document.getElementById('leave');
  var gateEl = document.getElementById('gate');

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Isi lab tidak bisa dijangkau (tab/klik) sebelum gerbang dibuka.
  indexEl.inert = true;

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

  sessionEl.textContent = '刀 0X' + hexPair(4) + '·' + hexPair(2);

  /* ---------------- Geometri katana ----------------
     Sumbu X = panjang bilah. Y = tinggi (punggung bilah di atas,
     mata bilah di bawah). Z = tebal.                            */

  var VERTS = [];   // [x, y, z]
  var EDGES = [];   // [i, j, jenis]  0 = emas, 1 = emas terang, 2 = merah

  function addVert(x, y, z) {
    VERTS.push([x, y, z]);
    return VERTS.length - 1;
  }

  function ringVerts(x, cy, ry, rz, n, phase) {
    var idx = [];
    for (var k = 0; k < n; k++) {
      var a = phase + (k / n) * Math.PI * 2;
      idx.push(addVert(x, cy + Math.sin(a) * ry, Math.cos(a) * rz));
    }
    return idx;
  }

  function connect(a, b, kinds) {
    // Dua cincin boleh berbeda jumlah titik (mis. gagang 8 → tsuba 16);
    // hanya pasangan yang benar-benar ada yang disambung.
    var n = Math.min(a.length, b.length);
    for (var k = 0; k < n; k++) {
      var kind = (typeof kinds === 'number') ? kinds : kinds[k];
      EDGES.push([a[k], b[k], kind]);
    }
  }

  function closeLoop(a, kind) {
    for (var k = 0; k < a.length; k++) {
      EDGES.push([a[k], a[(k + 1) % a.length], kind]);
    }
  }

  function capFan(ring, x, cy, kind) {
    var center = addVert(x, cy, 0);
    for (var k = 0; k < ring.length; k++) {
      EDGES.push([ring[k], center, kind]);
      EDGES.push([ring[k], ring[(k + 1) % ring.length], kind]);
    }
  }

  (function buildKatana() {
    var i, u, ring;

    /* --- Gagang (tsuka) --- */
    var handleFirst = null;
    var handleLast = null;
    var HANDLE_N = 9;

    for (i = 0; i <= HANDLE_N; i++) {
      u = i / HANDLE_N;
      var hx = -0.62 + 0.70 * u;
      var bulge = 0.004 * Math.sin(u * Math.PI);
      ring = ringVerts(hx, 0, 0.044 + bulge, 0.030 + bulge * 0.8, 8, Math.PI / 8);

      if (handleFirst === null) { handleFirst = ring; }
      if (i > 0) {
        connect(handleLast, ring, 0);
        if (i % 2 === 1) { closeLoop(ring, 2); }
      }
      handleLast = ring;
    }

    // Ujung gagang (kashira)
    capFan(handleFirst, -0.655, 0, 2);

    /* --- Pelindung (tsuba) --- */
    var guardBack = ringVerts(0.075, 0, 0.130, 0.100, 16, 0);
    var guardFront = ringVerts(0.100, 0, 0.130, 0.100, 16, 0);

    connect(handleLast, guardBack, 2);
    connect(guardBack, guardFront, 2);
    closeLoop(guardFront, 2);

    /* --- Bilah --- */
    var BLADE_N = 22;
    var prev = null;

    for (i = 0; i <= BLADE_N; i++) {
      u = i / BLADE_N;
      var bx = 0.100 + 1.40 * u;
      var by = 0.17 * u * u;                                   // lengkung bilah
      var ry = 0.052 * Math.pow(1 - u, 0.62) + 0.0015;
      var rz = 0.016 * Math.pow(1 - u, 0.70) + 0.0010;

      // Mata bilah ada di indeks 3 (sudut -90 derajat).
      ring = ringVerts(bx, by, ry, rz, 6, Math.PI / 2);

      if (prev) {
        connect(prev, ring, [0, 0, 0, 1, 0, 0]);
        if (i % 2 === 0) { closeLoop(ring, 0); }
      } else {
        connect(guardFront, ring, 0);
      }
      prev = ring;
    }

    // Ujung bilah (kissaki)
    var tip = addVert(0.100 + 1.455, 0.176, 0);
    for (i = 0; i < prev.length; i++) {
      EDGES.push([prev[i], tip, i === 3 ? 1 : 0]);
    }
  })();

  var VN = VERTS.length;
  var PV = new Float32Array(VN * 3);

  // Wadah garis per (jenis, tingkat kedalaman).
  var BUCKETS = 5;
  var paths = [];
  for (var pb = 0; pb < 3 * BUCKETS; pb++) { paths.push([]); }

  var COLORS = [
    '151,118,32',   // emas tua
    '246,232,196',  // emas terang / mata bilah
    '196,32,58'     // merah tsuba
  ];

  /* ---------------- Partikel debu ---------------- */

  var embers = [];

  function buildEmbers() {
    embers.length = 0;
    var n = Math.round(Math.min(46, Math.max(18, W / 16)));

    for (var i = 0; i < n; i++) {
      embers.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.5 + Math.random() * 1.4,
        v: 0.008 + Math.random() * 0.030,
        ph: Math.random() * Math.PI * 2,
        sp: 0.4 + Math.random() * 1.0,
        sw: 0.002 + Math.random() * 0.006
      });
    }
  }

  /* ---------------- Gambar satu bingkai ---------------- */

  var bootP = 0;      // animasi masuk halaman
  var enterP = 0;     // 0 = di gerbang, 1 = di dalam
  var enterTarget = 0;

  function drawScene(t, dt) {
    ctx.clearRect(0, 0, W, H);

    var fade = (1 - enterP * 0.45) * Math.min(1, bootP * 1.4);

    /* --- Debu yang naik --- */
    if (embers.length) {
      ctx.fillStyle = 'rgb(230, 201, 121)';
      for (var e = 0; e < embers.length; e++) {
        var em = embers[e];
        em.y -= em.v * dt * 0.06;
        if (em.y < -0.05) {
          em.y = 1.05;
          em.x = Math.random();
        }

        var a = (0.10 + 0.34 * (0.5 + 0.5 * Math.sin(t * em.sp + em.ph))) * fade;
        if (a <= 0.012) { continue; }

        ctx.globalAlpha = a;
        var px = (em.x + Math.sin(t * 0.45 + em.ph) * em.sw) * W;
        ctx.fillRect(px, em.y * H, em.r, em.r);
      }
      ctx.globalAlpha = 1;
    }

    /* --- Katana --- */
    var yaw = t * 0.30 + enterP * 1.1;
    var pitch = 0.22;
    var tilt = 0.46;   // positif: mata bilah mengarah ke kanan atas

    var cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    var cosP = Math.cos(pitch), sinP = Math.sin(pitch);
    var cosT = Math.cos(tilt), sinT = Math.sin(tilt);

    var camD = 3.4;
    var S = Math.min(W, H) * 0.30 * (1 + enterP * 0.14);
    var ox = W * 0.5;
    var oy = H * 0.42 + Math.sin(t * 0.5) * H * 0.006;

    for (var i = 0; i < VN; i++) {
      var vx = VERTS[i][0], vy = VERTS[i][1], vz = VERTS[i][2];

      // miringkan diagonal (sumbu Z)
      var x1 = vx * cosT - vy * sinT;
      var y1 = vx * sinT + vy * cosT;

      // tengadahkan sedikit (sumbu X)
      var y2 = y1 * cosP - vz * sinP;
      var z2 = y1 * sinP + vz * cosP;

      // putar perlahan (sumbu Y)
      var x3 = x1 * cosY + z2 * sinY;
      var z3 = -x1 * sinY + z2 * cosY;

      var k = camD / (camD + z3);

      PV[i * 3] = ox + x3 * S * k;
      PV[i * 3 + 1] = oy - y2 * S * k;
      PV[i * 3 + 2] = z3;
    }

    for (var bq = 0; bq < paths.length; bq++) { paths[bq].length = 0; }

    for (var ed = 0; ed < EDGES.length; ed++) {
      var A = EDGES[ed][0];
      var B = EDGES[ed][1];
      var kind = EDGES[ed][2];

      var depth = 0.5 - (PV[A * 3 + 2] + PV[B * 3 + 2]) * 0.45;
      if (depth < 0.06) { depth = 0.06; }
      if (depth > 1) { depth = 1; }

      var bi = (depth * BUCKETS) | 0;
      if (bi >= BUCKETS) { bi = BUCKETS - 1; }

      var arr = paths[kind * BUCKETS + bi];
      arr.push(PV[A * 3], PV[A * 3 + 1], PV[B * 3], PV[B * 3 + 1]);
    }

    ctx.lineCap = 'round';

    for (var kd = 0; kd < 3; kd++) {
      for (var bb = 0; bb < BUCKETS; bb++) {
        var line = paths[kd * BUCKETS + bb];
        if (!line.length) { continue; }

        var d = (bb + 1) / BUCKETS;
        var alpha = (0.14 + 0.72 * d * d) * fade;

        ctx.strokeStyle = 'rgba(' + COLORS[kd] + ',' + alpha.toFixed(3) + ')';
        ctx.lineWidth = 0.6 + d * 0.8;
        ctx.beginPath();

        for (var q = 0; q < line.length; q += 4) {
          ctx.moveTo(line[q], line[q + 1]);
          ctx.lineTo(line[q + 2], line[q + 3]);
        }
        ctx.stroke();
      }
    }
  }

  /* ---------------- Tahan untuk masuk ---------------- */

  var RING_LEN = 295.31;      // 2 * pi * 47
  var HOLD_MS = 1100;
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
        holdFill.style.strokeDashoffset = RING_LEN.toFixed(1);
      }
      return;
    }

    holdP += holding ? (dt * 1000) / HOLD_MS : -(dt * 1000) / HOLD_DECAY_MS;
    if (holdP < 0) { holdP = 0; }
    if (holdP > 1) { holdP = 1; }

    var offset = RING_LEN * (1 - holdP);
    if (Math.abs(offset - holdShown) > 0.35) {
      holdShown = offset;
      holdFill.style.strokeDashoffset = offset.toFixed(1);
    }

    if (holding && holdP >= 1) { enter(); }
  }

  function startHold() {
    if (entered) { return; }
    // Tanpa gerak, menahan lama tidak masuk akal: satu tekan langsung masuk.
    if (reduceMotion) { enter(); return; }
    holding = true;
    sealBtn.classList.add('is-holding');
  }

  function stopHold() {
    holding = false;
    sealBtn.classList.remove('is-holding');
  }

  function enter() {
    if (entered) { return; }
    entered = true;
    holding = false;
    sealBtn.classList.remove('is-holding');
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
      sealBtn.focus({ preventScroll: true });
    } catch (err) {
      sealBtn.focus();
    }
  }

  sealBtn.addEventListener('pointerdown', function (e) {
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

  sealBtn.addEventListener('keydown', function (e) {
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'Spacebar') {
      e.preventDefault();
      if (!e.repeat) { enter(); }
    }
  });

  sealBtn.addEventListener('keyup', function (e) {
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'Spacebar') {
      e.preventDefault();
      stopHold();
    }
  });

  // Klik dari pembaca layar (tanpa pointer) tetap bisa masuk.
  sealBtn.addEventListener('click', function (e) {
    if (e.detail === 0) { enter(); }
  });

  menuTrigger.addEventListener('click', function () {
    if (entered) { leave(); } else { enter(); }
  });

  leaveBtn.addEventListener('click', leave);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && entered) { leave(); }
  });

  /* ---------------- Label dan bahasa ---------------- */

  var holdLabel = document.getElementById('holdLabel');
  var languageToggle = document.getElementById('languageToggle');
  var LABEL = 'TEKAN UNTUK MASUK';
  var GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+*#%&';
  var labelGen = 0;
  var language = 'id';

  var copy = {
    id: {
      hold: 'TEKAN UNTUK MASUK',
      gateKicker: 'Portofolio — 2026',
      role: 'Desainer & pengembang web',
      work1: 'React · D3 · Sistem desain',
      work2: 'Next.js · Pembayaran · SEO',
      work3: 'Astro · Markdown · Tipografi',
      exit: '[ KELUAR ]',
      menu: 'Buka menu',
      enter: 'Tekan untuk masuk',
      index: 'Isi portofolio',
      github: 'GitHub Ardy Gancio, buka di tab baru',
      instagram: 'Instagram Ardy Gancio, buka di tab baru',
      facebook: 'Facebook Ardy Gancio, buka di tab baru',
      telegram: 'Telegram Ardy Gancio, buka di tab baru',
      tiktok: 'TikTok Ardy Gancio, buka di tab baru',
      toggle: 'EN',
      toggleLabel: 'Ganti bahasa ke Inggris',
      description: 'Ardy Gancio — desainer & pengembang web. Portofolio, karya, dan kontak.',
      share: 'Desainer & pengembang web. Tekan untuk masuk.'
    },
    en: {
      hold: 'TAP TO ENTER',
      gateKicker: 'Portfolio — 2026',
      role: 'Web designer & developer',
      work1: 'React · D3 · Design systems',
      work2: 'Next.js · Payments · SEO',
      work3: 'Astro · Markdown · Typography',
      exit: '[ EXIT ]',
      menu: 'Open menu',
      enter: 'Tap to enter',
      index: 'Portfolio contents',
      github: "Open Ardy Gancio's GitHub in a new tab",
      instagram: "Open Ardy Gancio's Instagram in a new tab",
      facebook: "Open Ardy Gancio's Facebook in a new tab",
      telegram: "Open Ardy Gancio's Telegram in a new tab",
      tiktok: "Open Ardy Gancio's TikTok in a new tab",
      toggle: 'ID',
      toggleLabel: 'Switch language to Indonesian',
      description: 'Ardy Gancio — web designer & developer. Portfolio, selected work, and contact.',
      share: 'Web designer & developer. Tap to enter.'
    }
  };

  function animateLabel(target, ms) {
    var node = holdLabel.firstChild;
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

  function applyLanguage(next) {
    language = next;
    var text = copy[next];

    document.documentElement.lang = next;
    document.getElementById('gateKicker').textContent = text.gateKicker;
    document.getElementById('gateTagline').textContent = text.role;
    document.getElementById('indexRole').textContent = text.role;
    document.getElementById('workTag1').textContent = text.work1;
    document.getElementById('workTag2').textContent = text.work2;
    document.getElementById('workTag3').textContent = text.work3;
    document.getElementById('leave').textContent = text.exit;
    document.getElementById('menuTrigger').setAttribute('aria-label', text.menu);
    document.getElementById('hold').setAttribute('aria-label', text.enter);
    document.getElementById('index').setAttribute('aria-label', text.index);
    document.querySelectorAll('.social-link').forEach(function (link) {
      var platform = link.getAttribute('data-platform');
      link.setAttribute('aria-label', text[platform] || text.github);
    });
    document.getElementById('modelCreditLabel').textContent = next === 'id' ? 'Model 3D:' : '3D model:';
    holdLabel.textContent = text.hold;
    LABEL = text.hold;
    languageToggle.textContent = text.toggle;
    languageToggle.setAttribute('aria-label', text.toggleLabel);
    languageToggle.setAttribute('aria-pressed', next === 'en' ? 'true' : 'false');
    document.querySelector('meta[name="description"]').setAttribute('content', text.description);
    document.querySelector('meta[property="og:description"]').setAttribute('content', text.share);
    document.querySelector('meta[name="twitter:description"]').setAttribute('content', text.share);
  }

  try {
    language = window.localStorage.getItem('portfolio-language') === 'en' ? 'en' : 'id';
  } catch (err) {
    language = 'id';
  }

  languageToggle.addEventListener('click', function () {
    applyLanguage(language === 'id' ? 'en' : 'id');
    animateLabel(LABEL, 450);
    try {
      window.localStorage.setItem('portfolio-language', language);
    } catch (err) {
      // Bahasa tetap dapat diganti untuk sesi ini jika penyimpanan tidak tersedia.
    }
  });

  applyLanguage(language);

  /* ---------------- Model 3D progresif ---------------- */

  var modelShell = document.getElementById('modelShell');
  var samuraiApi = null;
  var modelStarted = false;
  var modelScheduled = false;
  var viewerReady = false;
  var meshReady = false;
  var texturesReady = false;
  var revealPending = false;

  function progressIsComplete(event) {
    var factor = typeof event === 'number' ? event : (event && parseFloat(event.factor));
    return factor >= 0.99;
  }

  function revealModelWhenReady() {
    if (!viewerReady || !meshReady || !texturesReady || revealPending) { return; }
    revealPending = true;
    window.setTimeout(function () {
      modelShell.classList.add('is-ready');
      document.body.classList.add('has-samurai-model');
    }, 500);
  }

  function initSamuraiViewer() {
    if (!window.Sketchfab) { return; }

    var iframe = document.createElement('iframe');
    iframe.title = 'Shadowflame Samurai 3D model by dark_igorek';
    iframe.setAttribute('allow', 'autoplay; fullscreen; xr-spatial-tracking');
    iframe.setAttribute('allowfullscreen', '');
    iframe.setAttribute('loading', 'eager');
    modelShell.appendChild(iframe);

    var client = new window.Sketchfab(iframe);
    client.init('03def921ed814b3a9de5c5962b86a45c', {
      autostart: 0,
      autospin: reduceMotion ? 0 : 0.06,
      camera: 0,
      preload: 0,
      max_texture_size: window.innerWidth <= 640 ? 512 : 1024,
      dnt: 1,
      ui_theme: 'dark',
      success: function (api) {
        samuraiApi = api;
        api.addEventListener('viewerready', function () {
          viewerReady = true;
          revealModelWhenReady();
        });
        api.addEventListener('modelLoadProgress', function (event) {
          if (progressIsComplete(event)) {
            meshReady = true;
            revealModelWhenReady();
          }
        });
        api.addEventListener('textureLoadProgress', function (event) {
          if (progressIsComplete(event)) {
            texturesReady = true;
            revealModelWhenReady();
          }
        });
        api.start();
      },
      error: function () {
        modelShell.classList.remove('is-ready');
      }
    });
  }

  function startModelLoad() {
    if (modelScheduled || modelStarted || document.hidden) { return; }
    modelScheduled = true;

    function loadViewerApi() {
      modelScheduled = false;
      if (modelStarted || document.hidden) { return; }
      modelStarted = true;

      var apiScript = document.createElement('script');
      apiScript.src = 'https://static.sketchfab.com/api/sketchfab-viewer-1.12.1.js';
      apiScript.async = true;
      apiScript.onload = initSamuraiViewer;
      document.head.appendChild(apiScript);
    }

    if (window.requestIdleCallback) {
      window.requestIdleCallback(loadViewerApi, { timeout: 2800 });
    } else {
      window.setTimeout(loadViewerApi, 1600);
    }
  }

  function scheduleModelAfterPageLoad() {
    if (window.requestIdleCallback) {
      startModelLoad();
    } else {
      window.setTimeout(startModelLoad, 900);
    }
  }

  if (document.readyState === 'complete') {
    scheduleModelAfterPageLoad();
  } else {
    window.addEventListener('load', scheduleModelAfterPageLoad, { once: true });
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (samuraiApi) { samuraiApi.stop(); }
    } else if (samuraiApi) {
      samuraiApi.start();
    } else {
      startModelLoad();
    }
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
      bootP += dt / 1.2;
      if (bootP > 1) { bootP = 1; }
    }

    if (enterP !== enterTarget) {
      enterP += (enterTarget - enterP) * Math.min(1, dt * 6);
      if (Math.abs(enterTarget - enterP) < 0.002) { enterP = enterTarget; }
    }

    updateHold(dt);
    drawScene(elapsed, dt);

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
    if (document.hidden) { stop(); } else { start(); }
  });

  /* ---------------- Ukuran layar ---------------- */

  var resizeTimer = 0;

  function applySize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;

    canvas.width = Math.max(1, Math.round(W * DPR));
    canvas.height = Math.max(1, Math.round(H * DPR));

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    buildEmbers();
    drawScene(elapsed, 0);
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
  animateLabel(LABEL, 950);

  if (reduceMotion) {
    bootP = 1;
    drawScene(0, 0);
  } else {
    start();
  }
})();
