'use strict';
// Cocos Creator extension entry (editor main process). Default OFF:
// the server starts only via menu Studio > Start Server.

let handle = null;

function projectPath() {
  try {
    if (typeof Editor !== 'undefined' && Editor.Project && Editor.Project.path) {
      return Editor.Project.path;
    }
  } catch (e) {}
  return process.cwd();
}

function extensionVersion() {
  try {
    return require('../package.json').version;
  } catch (e) {
    return '0.0.0';
  }
}

async function editorRequest(service, method) {
  const args = Array.prototype.slice.call(arguments, 2);
  try {
    if (typeof Editor !== 'undefined' && Editor.Message) {
      return await Editor.Message.request.apply(Editor.Message, [service, method].concat(args));
    }
  } catch (e) {
    return { error: String((e && e.message) || e) };
  }
  return { error: 'Editor.Message unavailable' };
}

exports.load = function load() {};

exports.unload = function unload() {
  try {
    stopSync();
  } catch (e) {}
};

function stopSync() {
  if (!handle) return;
  const h = handle;
  handle = null;
  h.close();
  console.log('[studio] server stopped');
}

exports.methods = {
  async startServer() {
    if (handle) {
      console.log('[studio] server already running at http://127.0.0.1:' + handle.port);
      return;
    }
    const { createStudioServer } = require('./lib/server');
    handle = await createStudioServer({
      port: Number(process.env.STUDIO_PORT) || 7457,
      projectPath: projectPath(),
      extensionVersion: extensionVersion(),
      staticAgentPath: require('path').join(__dirname, '..', 'static', 'agent.js'),
      editorBridge: { request: editorRequest },
      logger: console,
    });
  },
  async stopServer() {
    if (!handle) {
      console.log('[studio] server is not running');
      return;
    }
    stopSync();
  },
};
