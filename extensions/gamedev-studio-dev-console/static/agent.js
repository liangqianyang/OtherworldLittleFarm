/*! gamedev-studio agent v0.1.0 — in-page runtime for the SGBP bridge (dev only).
 * Loaded by <script src="http://127.0.0.1:7457/agent.js"></script> in the preview template.
 * Speaks JSON over WebSocket to the cocos-dev-console extension server.
 * Self-guarding: safe to include twice; failures never break the game. */
(function () {
  'use strict';
  var VERSION = '0.1.0';
  var PROTOCOL = 1;
  var DEFAULT_PORT = 7457;

  if (window.__studioAgent) {
    try { console.log('[studio-agent] already active v' + window.__studioAgent.version); } catch (e) {}
    return;
  }

  // ---------- helpers ----------
  function nowIso() {
    try { return new Date().toISOString(); } catch (e) { return String(Date.now()); }
  }
  function safeText(v) {
    try {
      if (typeof v === 'string') return v;
      if (v instanceof Error) return String(v && v.message ? v.message : v);
      return JSON.stringify(v);
    } catch (e) { return String(v); }
  }
  function serialize(value) {
    // JSON-safe with cycle guard; returns {json, error?} style plain value.
    var seen = [];
    try {
      return JSON.parse(JSON.stringify(value, function (k, v) {
        if (typeof v === 'function') return '[function ' + (v.name || 'anonymous') + ']';
        if (v && typeof v === 'object') {
          if (seen.indexOf(v) >= 0) return '[circular]';
          seen.push(v);
          if (seen.length > 200) return '[too deep]';
        }
        return v;
      }));
    } catch (e) {
      return { __unserializable: safeText(e && e.message ? e.message : e) };
    }
  }

  // ---------- deterministic PRNG (agent + gameplay share one source) ----------
  function makeRng(seed) {
    // mulberry32
    var a = (typeof seed === 'number' && isFinite(seed)) ? (seed >>> 0) : 0x9e3779b9;
    return function rng() {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- console + trace rings ----------
  var LOG_CAP = 500;
  var TRACE_CAP = 200;
  var logs = [];
  var logCursor = 0;
  var trace = [];
  var nativeConsole = {};
  var levels = ['log', 'warn', 'error', 'info'];
  for (var li = 0; li < levels.length; li++) {
    (function (level) {
      var orig = console[level] ? console[level].bind(console) : function () {};
      nativeConsole[level] = orig;
      console[level] = function () {
        var parts = [];
        for (var i = 0; i < arguments.length; i++) parts.push(safeText(arguments[i]));
        logs.push({ t: nowIso(), level: level, text: parts.join(' ') });
        if (logs.length > LOG_CAP) logs.shift();
        logCursor++;
        try { orig.apply(null, arguments); } catch (e2) {}
      };
    })(levels[li]);
  }

  // ---------- engine wait ----------
  var cc = null;
  function engineReady() {
    return !!(window.cc && window.cc.director && window.cc.director.getScene);
  }
  function engineVersion() {
    try {
      if (window.cc && window.cc.ENGINE_VERSION) return String(window.cc.ENGINE_VERSION);
      if (window.cc && window.cc.game && window.cc.game.version) return String(window.cc.game.version);
    } catch (e) {}
    return 'unknown';
  }
  function currentSceneName() {
    try {
      var ccv = window.cc;
      var s = ccv && ccv.director ? ccv.director.getScene() : null;
      return s ? (s.name || '(scene)') : null;
    } catch (e) { return null; }
  }

  // ---------- scene tree (bounded) ----------
  function buildTree(node, depth) {
    var out = {
      name: node.name || '(node)',
      active: !!node.activeInHierarchy,
      uuid: node.uuid || undefined,
      children: [],
    };
    var kids = node.children || [];
    if (depth > 0) {
      for (var i = 0; i < kids.length && i < 64; i++) {
        out.children.push(buildTree(kids[i], depth - 1));
      }
      if (kids.length > 64) out.children.push({ name: '… ' + (kids.length - 64) + ' more' });
    } else if (kids.length) {
      out.children.push({ name: '… ' + kids.length + ' children' });
    }
    return out;
  }

  // ---------- providers registry ----------
  var providers = {};
  function provide(name, fn) {
    if (typeof name !== 'string' || typeof fn !== 'function') return false;
    providers[name] = fn;
    nativeConsole.log('[studio-agent] provider registered: ' + name);
    return true;
  }

  // ---------- screenshot (offscreen RenderTexture → 2D canvas → dataURL) ----------
  // Direct gl.readPixels on the default framebuffer returns black when
  // preserveDrawingBuffer is false (buffer cleared after presentation).
  // Instead: point the UI camera at a temporary RenderTexture, let it render
  // one frame, readPixels from that RT, flip rows, then restore the camera.
  function rtToDataUrl(rt, w, h, scale) {
    var px = rt.readPixels();
    var tmp = document.createElement('canvas');
    tmp.width = w; tmp.height = h;
    var ctx = tmp.getContext('2d');
    var img = ctx.createImageData(w, h);
    var rowBytes = w * 4;
    for (var y = 0; y < h; y++) {
      // WebGL origin is bottom-left → flip vertically
      var src = (h - 1 - y) * rowBytes;
      var dst = y * rowBytes;
      for (var x = 0; x < rowBytes; x++) img.data[dst + x] = px[src + x];
    }
    ctx.putImageData(img, 0, 0);
    var outW = w, outH = h;
    if (scale && scale > 0 && scale < 1) {
      outW = Math.max(1, Math.round(w * scale));
      outH = Math.max(1, Math.round(h * scale));
      var small = document.createElement('canvas');
      small.width = outW; small.height = outH;
      var sctx = small.getContext('2d');
      sctx.drawImage(tmp, 0, 0, outW, outH);
      return { dataUrl: small.toDataURL('image/png'), width: outW, height: outH };
    }
    return { dataUrl: tmp.toDataURL('image/png'), width: w, height: h };
  }
  function doScreenshot(args) {
    var ccLocal = window.cc;
    if (!ccLocal || !ccLocal.director || !ccLocal.director.on) {
      return { error: 'engine not ready' };
    }
    return new Promise(function (resolve) {
      var settled = false;
      var fallback = setTimeout(function () {
        if (settled) return;
        settled = true;
        restoreCamera();
        resolve({ error: 'screenshot timeout (RT render did not settle within 3s)' });
      }, 3000);
      var camComp = null;
      var oldRT = null;
      var rt = null;
      var rtW = 0;
      var rtH = 0;
      function restoreCamera() {
        try {
          if (camComp) camComp.targetTexture = oldRT || null;
          if (rt) rt.destroy();
        } catch (e) { /* restore best-effort */ }
        camComp = null; rt = null;
      }
      function finish() {
        if (settled) return;
        settled = true;
        clearTimeout(fallback);
        try {
          var out = rtToDataUrl(rt, rtW, rtH, args && args.scale);
          restoreCamera();
          out.takenAt = nowIso();
          resolve(out);
        } catch (e) {
          restoreCamera();
          resolve({ error: 'screenshot failed: ' + safeText(e && e.message ? e.message : e) });
        }
      }
      try {
        camComp = null;
        var camNode = ccLocal.find('Canvas/Camera');
        if (camNode) camComp = camNode.getComponent('cc.Camera');
        if (!camComp && ccLocal.director.root && ccLocal.director.root.camera) {
          camComp = ccLocal.director.root.camera.main;
        }
        if (!camComp || !ccLocal.RenderTexture) throw new Error('no camera or RenderTexture unavailable');
        var view = ccLocal.view.getVisibleSize();
        var s = (args && args.scale > 0 && args.scale <= 1) ? args.scale : 1;
        rtW = Math.max(1, Math.round(view.width * s));
        rtH = Math.max(1, Math.round(view.height * s));
        oldRT = camComp.targetTexture;
        rt = new ccLocal.RenderTexture();
        rt.reset({ name: 'studio-shot', width: rtW, height: rtH });
        camComp.targetTexture = rt;
        // RT holds the last rendered frame; wait for a couple of frames.
        setTimeout(finish, 200);
      } catch (e) {
        restoreCamera();
        resolve({ error: 'screenshot failed: ' + safeText(e && e.message ? e.message : e) });
      }
    });
  }

  // ---------- command handlers ----------
  function cmdState(args) {
    var sections = String((args && args.sections) || '').split(',');
    function want(s) {
      return !sections.length || !sections[0] || sections.indexOf(s) >= 0;
    }
    var out = {};
    var ccv = window.cc;
    if (want('game')) {
      out.game = {
        paused: !!(ccv && ccv.game && ccv.game.paused),
        frameRate: (ccv && ccv.game && ccv.game.frameRate) || null,
        engineVersion: engineVersion(),
      };
    }
    if (want('scene')) {
      var depth = args && args.depth ? Number(args.depth) : 3;
      if (!(depth > 0)) depth = 3;
      if (depth > 8) depth = 8;
      var scene = ccv && ccv.director ? ccv.director.getScene() : null;
      out.scene = scene
        ? { name: scene.name || '(scene)', nodes: buildTree(scene, depth) }
        : { name: null, nodes: [] };
    }
    if (want('providers')) {
      out.providers = Object.keys(providers);
    }
    if (want('logs')) {
      out.logs = { cursor: logCursor, entries: logs.slice(-200) };
    }
    out.agent = { version: VERSION, protocol: PROTOCOL };
    return out;
  }
  function cmdExec(args) {
    var script = String((args && args.script) || '');
    var result = window.eval(script); // dev tool: explicit code eval
    return { result: serialize(result) };
  }
  function cmdLogs(args) {
    var since = args && args.since ? Number(args.since) : 0;
    var entries = [];
    for (var i = 0; i < logs.length; i++) {
      if (logs[i] && (logCursor - logs.length + i) > since) entries.push(logs[i]);
    }
    return { cursor: logCursor, entries: entries.slice(-200) };
  }
  function cmdSeed(args) {
    // M4: per-game seed service. For now register + echo.
    var scope = String((args && args.scope) || 'default');
    window.__studioSeeds = window.__studioSeeds || {};
    window.__studioSeeds[scope] = args && args.value !== undefined ? args.value : null;
    return { ok: true, scope: scope, note: 'seed stored; game code reads window.__studioSeeds' };
  }
  function cmdRecord(args) {
    // M4: action recording/replay hooks. Unimplemented = hard error → 502.
    throw new Error('record not implemented until M4');
  }

  var handlers = {
    state: cmdState,
    exec: cmdExec,
    screenshot: doScreenshot,
    logs: cmdLogs,
    seed: cmdSeed,
    record: cmdRecord,
  };

  // ---------- public API ----------
  window.__studio = {
    version: VERSION,
    protocol: PROTOCOL,
    provide: provide,
    rng: makeRng(1),
    setRngSeed: function (seed) { window.__studio.rng = makeRng(seed); return true; },
    traceStep: function (label, data) {
      trace.push({ t: nowIso(), label: safeText(label), data: serialize(data) });
      if (trace.length > TRACE_CAP) trace.shift();
      return true;
    },
    getTrace: function () { return trace.slice(); },
    clearTrace: function () { trace.length = 0; return true; },
    status: function () {
      return { connected: !!(ws && ws.readyState === 1), engine: engineVersion(), scene: currentSceneName(), providers: Object.keys(providers) };
    },
  };
  window.__studioAgent = window.__studio;

  // ---------- websocket link ----------
  var ws = null;
  var attempts = 0;
  var closedByUs = false;
  function agentPort() {
    try {
      var m = /[?&]studio=(\d+)/.exec(String(window.location.search || ''));
      if (m) return Number(m[1]);
    } catch (e) {}
    return DEFAULT_PORT;
  }
  function send(obj) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
  }
  function hello() {
    send({
      type: 'hello',
      protocol: PROTOCOL,
      agent: 'cocos-agent/' + VERSION,
      engine: engineVersion(),
      scene: currentSceneName(),
      href: String(window.location.href || ''),
    });
  }
  function dispatch(msg) {
    var fn = handlers[msg.name];
    if (!fn) {
      send({ type: 'result', id: msg.id, ok: false, error: 'unknown command: ' + msg.name });
      return;
    }
    Promise.resolve()
      .then(function () { return fn(msg.args || {}); })
      .then(function (data) { send({ type: 'result', id: msg.id, ok: true, data: data === undefined ? {} : data }); })
      .catch(function (err) {
        send({ type: 'result', id: msg.id, ok: false, error: safeText(err && err.message ? err.message : err) });
      });
  }
  function connect() {
    closedByUs = false;
    var url = (window.location.protocol === 'https:' ? 'wss://' : 'ws://') + '127.0.0.1:' + agentPort() + '/agent';
    var sock;
    try {
      sock = new WebSocket(url);
    } catch (e) {
      scheduleReconnect();
      return;
    }
    ws = sock;
    sock.onopen = function () {
      attempts = 0;
      nativeConsole.log('[studio-agent] v' + VERSION + ' connected to ' + url);
      hello();
    };
    sock.onmessage = function (ev) {
      var msg;
      try { msg = JSON.parse(String(ev.data)); } catch (e) { return; }
      if (msg && msg.type === 'cmd' && msg.id) dispatch(msg);
    };
    sock.onclose = function () {
      if (ws === sock) ws = null;
      if (!closedByUs) scheduleReconnect();
    };
    sock.onerror = function () {};
  }
  function scheduleReconnect() {
    attempts++;
    var delay = Math.min(5000, 500 * attempts);
    setTimeout(connect, delay);
  }

  function waitEngine() {
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (engineReady()) {
        clearInterval(timer);
        nativeConsole.log('[studio-agent] engine ready (cc ' + engineVersion() + '), linking to dev console…');
        connect();
      } else if (tries >= 600) {
        clearInterval(timer);
        nativeConsole.error('[studio-agent] engine not detected after 60s; agent idle');
      }
    }, 100);
  }

  waitEngine();
})();
