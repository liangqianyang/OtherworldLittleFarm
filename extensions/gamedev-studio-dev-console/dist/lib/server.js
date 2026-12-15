'use strict';
// SGBP v1 server: REST for the AI side, one WS agent channel for the game.
// Loopback only. Token auth from <project>/.temp/studio-token (created on start).

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { attachWsServer } = require('./ws');

const PROTOCOL = 1;
const DEFAULT_PORT = 7457;
const DEFAULT_CMD_TIMEOUT_MS = 20000;
const OPEN_PATHS = new Set(['/version', '/health', '/agent.js']);

function httpError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode });
}

function createStudioServer(options = {}) {
  const rawPort = Number(options.port);
  const port = Number.isFinite(rawPort) ? rawPort : DEFAULT_PORT;
  const projectPath = options.projectPath || process.cwd();
  const extensionVersion = options.extensionVersion || '0.0.0';
  const staticAgentPath = options.staticAgentPath ||
    path.resolve(__dirname, '..', '..', 'static', 'agent.js');
  const editorBridge = options.editorBridge || {
    request: async () => {
      throw new Error('editor bridge unavailable');
    },
  };
  const logger = options.logger || console;
  const cmdTimeoutMs = Number(options.cmdTimeoutMs) || DEFAULT_CMD_TIMEOUT_MS;

  let token = null;
  const tokenDir = path.join(projectPath, '.temp');
  const tokenPath = path.join(tokenDir, 'studio-token');
  try {
    fs.mkdirSync(tokenDir, { recursive: true });
    if (!fs.existsSync(tokenPath)) {
      fs.writeFileSync(tokenPath, crypto.randomBytes(24).toString('hex') + '\n');
    }
    token = String(fs.readFileSync(tokenPath, 'utf8')).trim() || null;
  } catch (e) {
    logger.warn('[studio] token file unavailable, running WITHOUT auth: ' + e.message);
  }

  let agentConn = null;
  let agentInfo = null;
  let cachedAgentJs = null;
  let cachedAgentMtime = 0;
  const pending = new Map();
  let cmdSeq = 0;
  const startedAt = new Date().toISOString();

  function sendToAgent(obj) {
    if (!agentConn) return false;
    agentConn.sendText(JSON.stringify(obj));
    return true;
  }

  function command(name, args, timeoutMs) {
    return new Promise((resolve, reject) => {
      if (!agentConn) {
        reject(httpError(503, 'no game client connected (open the preview page from the home screen)'));
        return;
      }
      const id = 'c' + (++cmdSeq);
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(httpError(504, 'agent did not answer "' + name + '" within ' + (timeoutMs || cmdTimeoutMs) + 'ms'));
      }, timeoutMs || cmdTimeoutMs);
      pending.set(id, { resolve, reject, timer });
      sendToAgent({ type: 'cmd', id, name, args: args || {} });
    });
  }

  function failAllPending(reason) {
    for (const [, p] of pending) {
      clearTimeout(p.timer);
      p.reject(httpError(503, reason));
    }
    pending.clear();
  }

  function handleResult(msg) {
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    clearTimeout(p.timer);
    if (msg.ok) p.resolve(msg.data === undefined ? {} : msg.data);
    else p.reject(httpError(502, String(msg.error || 'agent error')));
  }

  function corsHeaders() {
    return {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization,Content-Type',
    };
  }

  function sendJson(res, code, obj) {
    res.writeHead(code, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, corsHeaders()));
    res.end(JSON.stringify(obj));
  }

  function requireAuth(req) {
    if (!token) return;
    const got = Buffer.from(String(req.headers.authorization || ''));
    const want = Buffer.from('Bearer ' + token);
    const ok = got.length === want.length && crypto.timingSafeEqual(got, want);
    if (!ok) throw httpError(401, 'unauthorized: read the bearer token from ' + tokenPath);
  }

  function readBody(req, limit) {
    const cap = limit || 1024 * 1024;
    return new Promise((resolve, reject) => {
      const chunks = [];
      let size = 0;
      req.on('data', (c) => {
        size += c.length;
        if (size > cap) {
          reject(httpError(413, 'request body too large'));
          req.destroy();
          return;
        }
        chunks.push(c);
      });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  async function readJson(req) {
    const raw = await readBody(req);
    if (!raw) return {};
    try {
      return JSON.parse(raw);
    } catch (e) {
      throw httpError(400, 'invalid JSON body');
    }
  }

  async function editorScene() {
    try {
      const v = await editorBridge.request('scene', 'query-current-scene');
      return v === undefined ? null : v;
    } catch (e) {
      return null;
    }
  }

  async function versionInfo() {
    return {
      protocol: PROTOCOL,
      extension: extensionVersion,
      connected: !!agentConn,
      agent: agentInfo ? agentInfo.agent : null,
      engine: agentInfo ? agentInfo.engine : null,
      scene: agentInfo ? agentInfo.scene : null,
      editorScene: await editorScene(),
      port: httpServer.listening ? httpServer.address().port : port,
      startedAt,
    };
  }

  async function route(req, res) {
    const u = new URL(req.url, 'http://127.0.0.1');
    const p = u.pathname;
    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders());
      res.end();
      return;
    }
    if (req.method === 'GET' && p === '/agent.js') {
      if (!fs.existsSync(staticAgentPath)) throw httpError(404, 'agent runtime not found: ' + staticAgentPath);
      const mtime = fs.statSync(staticAgentPath).mtimeMs;
      if (!cachedAgentJs || mtime !== cachedAgentMtime) {
        cachedAgentJs = fs.readFileSync(staticAgentPath, 'utf8');
        cachedAgentMtime = mtime;
      }
      res.writeHead(200, Object.assign({ 'Content-Type': 'text/javascript; charset=utf-8' }, corsHeaders()));
      res.end(cachedAgentJs);
      return;
    }
    if (!OPEN_PATHS.has(p)) requireAuth(req);
    if (req.method === 'GET' && p === '/health') return sendJson(res, 200, { ok: true });
    if (req.method === 'GET' && p === '/version') return sendJson(res, 200, await versionInfo());
    if (req.method === 'GET' && p === '/state') {
      return sendJson(res, 200, await command('state', {
        sections: u.searchParams.get('sections') || '',
        depth: Number(u.searchParams.get('depth')) || 3,
      }));
    }
    if (req.method === 'GET' && p === '/screenshot') {
      return sendJson(res, 200, await command('screenshot', {}, 30000));
    }
    if (req.method === 'GET' && p === '/logs') {
      return sendJson(res, 200, await command('logs', { since: Number(u.searchParams.get('since')) || 0 }));
    }
    if (req.method === 'POST' && p === '/exec') {
      const body = await readJson(req);
      if (typeof body.script !== 'string' || !body.script) throw httpError(400, 'body must be {script: "..."}');
      if (body.script.length > 1000000) throw httpError(413, 'script too large (max 1000000 chars)');
      return sendJson(res, 200, await command('exec', { script: body.script }));
    }
    if (req.method === 'POST' && p === '/seed') {
      const body = await readJson(req);
      return sendJson(res, 200, await command('seed', { scope: body.scope || '', value: body.value }));
    }
    if (req.method === 'POST' && p === '/record') {
      const body = await readJson(req);
      return sendJson(res, 200, await command('record', { action: body.action || '' }));
    }
    if (req.method === 'POST' && p === '/editor/assets-refresh') {
      const body = await readJson(req);
      if (!body.url) throw httpError(400, 'body must be {url: "db://assets/..."}');
      const r = await editorBridge.request('asset-db', 'refresh-asset', body.url);
      if (r && r.error) throw httpError(500, String(r.error));
      return sendJson(res, 200, { ok: true, refreshed: body.url });
    }
    throw httpError(404, 'no route: ' + req.method + ' ' + p);
  }

  const httpServer = http.createServer((req, res) => {
    route(req, res).catch((err) => {
      const code = err.statusCode || 500;
      try {
        sendJson(res, code, { error: err.message });
      } catch (e) {}
    });
  });
  httpServer.on('clientError', (err, socket) => {
    try {
      socket.destroy();
    } catch (e) {}
  });

  attachWsServer(httpServer, {
    onConnection(conn) {
      if (agentConn && agentConn !== conn) {
        logger.log('[studio] replacing previous agent connection');
        try {
          agentConn.close();
        } catch (e) {}
      }
      agentConn = conn;
      conn.onText = (text) => {
        let msg;
        try {
          msg = JSON.parse(text);
        } catch (e) {
          return;
        }
        if (msg.type === 'hello') agentInfo = msg;
        else if (msg.type === 'result') handleResult(msg);
      };
      conn.onClose = () => {
        if (agentConn === conn) {
          agentConn = null;
          agentInfo = null;
          failAllPending('game client disconnected');
          logger.log('[studio] agent disconnected');
        }
      };
    },
  });

  return new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(port, '127.0.0.1', () => {
      const realPort = httpServer.address().port;
      logger.log('[studio] SGBP v' + PROTOCOL + ' listening on http://127.0.0.1:' + realPort);
      logger.log('[studio] token file: ' + tokenPath + (token ? '' : ' (auth disabled)'));
      resolve({
        httpServer,
        port: realPort,
        tokenPath,
        tokenSet: !!token,
        close: () => {
          failAllPending('server closing');
          if (agentConn) {
            try {
              agentConn.close();
            } catch (e) {}
            agentConn = null;
          }
          return new Promise((r) => httpServer.close(r));
        },
      });
    });
  });
}

module.exports = { createStudioServer, PROTOCOL };
