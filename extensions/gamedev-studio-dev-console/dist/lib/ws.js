'use strict';
// Minimal RFC6455 WebSocket server pieces. Zero dependencies.
// Only what SGBP v1 needs: one text/binary channel, fragmentation,
// masked client frames, ping/pong/close, 64-bit frame lengths.

const crypto = require('crypto');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function acceptKey(key) {
  return crypto.createHash('sha1').update(String(key) + WS_GUID).digest('base64');
}

function encodeFrameHeader(opcode, length, masked) {
  const maskBit = masked ? 0x80 : 0;
  let header;
  if (length < 126) {
    header = Buffer.alloc(2);
    header[1] = maskBit | length;
  } else if (length < 65536) {
    header = Buffer.alloc(4);
    header[1] = maskBit | 126;
    header.writeUInt16BE(length, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = maskBit | 127;
    header.writeBigUInt64BE(BigInt(length), 2);
  }
  header[0] = 0x80 | (opcode & 0x0f);
  return header;
}

function encodeFrame(opcode, payload) {
  return Buffer.concat([encodeFrameHeader(opcode, payload.length), payload]);
}

class FrameParser {
  // handlers: { onMessage(opcode, payload), onPing(payload), onPong(payload), onClose(payload) }
  constructor(handlers) {
    this.handlers = handlers || {};
    this.buf = Buffer.alloc(0);
    this.frag = null;
  }

  push(chunk) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    for (;;) {
      const b = this.buf;
      if (b.length < 2) return;
      const fin = (b[0] & 0x80) !== 0;
      const opcode = b[0] & 0x0f;
      const masked = (b[1] & 0x80) !== 0;
      let len = b[1] & 0x7f;
      let off = 2;
      if (len === 126) {
        if (b.length < off + 2) return;
        len = b.readUInt16BE(off);
        off += 2;
      } else if (len === 127) {
        if (b.length < off + 8) return;
        len = Number(b.readBigUInt64BE(off));
        off += 8;
      }
      let mask = null;
      if (masked) {
        if (b.length < off + 4) return;
        mask = b.subarray(off, off + 4);
        off += 4;
      }
      if (b.length < off + len) return;
      let payload = b.subarray(off, off + len);
      if (mask) {
        const un = Buffer.allocUnsafe(len);
        for (let i = 0; i < len; i++) un[i] = payload[i] ^ mask[i & 3];
        payload = un;
      }
      this.buf = b.subarray(off + len);
      this._dispatch({ fin, opcode, payload });
    }
  }

  _dispatch(f) {
    if (f.opcode === 0x9) {
      if (this.handlers.onPing) this.handlers.onPing(f.payload);
      return;
    }
    if (f.opcode === 0xa) {
      if (this.handlers.onPong) this.handlers.onPong(f.payload);
      return;
    }
    if (f.opcode === 0x8) {
      if (this.handlers.onClose) this.handlers.onClose(f.payload);
      return;
    }
    if (f.opcode === 0x1 || f.opcode === 0x2) {
      this.frag = { opcode: f.opcode, chunks: [f.payload] };
    } else if (f.opcode === 0x0) {
      if (!this.frag) return;
      this.frag.chunks.push(f.payload);
    } else {
      return;
    }
    if (f.fin && this.frag) {
      const whole = Buffer.concat(this.frag.chunks);
      const op = this.frag.opcode;
      this.frag = null;
      if (this.handlers.onMessage) this.handlers.onMessage(op, whole);
    }
  }
}

class WsConnection {
  constructor(socket) {
    this.socket = socket;
    this.closed = false;
    this.onText = null;
    this.onBinary = null;
    this.onClose = null;
    const parser = new FrameParser({
      onMessage: (op, payload) => {
        if (op === 0x1) {
          if (this.onText) this.onText(payload.toString('utf8'));
        } else if (this.onBinary) {
          this.onBinary(payload);
        }
      },
      onPing: (p) => this._send(0xa, p),
      onClose: () => this._teardown(),
    });
    socket.on('data', (c) => {
      try {
        parser.push(c);
      } catch (e) {
        this._teardown();
      }
    });
    socket.on('close', () => this._teardown());
    socket.on('error', () => this._teardown());
  }

  sendText(text) {
    this._send(0x1, Buffer.from(String(text), 'utf8'));
  }

  close() {
    try {
      this._send(0x8, Buffer.from([0x03, 0xe8]));
    } catch (e) {}
    this._teardown();
  }

  _send(opcode, payload) {
    if (this.closed) return;
    try {
      this.socket.write(encodeFrame(opcode, payload));
    } catch (e) {
      this._teardown();
    }
  }

  _teardown() {
    if (this.closed) return;
    this.closed = true;
    try {
      this.socket.destroy();
    } catch (e) {}
    if (this.onClose) this.onClose();
  }
}

function attachWsServer(httpServer, opts) {
  const wsPath = opts.wsPath || '/agent';
  const onConnection = opts.onConnection;
  httpServer.on('upgrade', (req, socket) => {
    const p = String(req.url || '').split('?')[0];
    const key = req.headers['sec-websocket-key'];
    const upgrade = String(req.headers.upgrade || '').toLowerCase();
    if (p !== wsPath || upgrade !== 'websocket' || !key) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      'Sec-WebSocket-Accept: ' + acceptKey(key) + '\r\n' +
      '\r\n'
    );
    socket.setNoDelay(true);
    onConnection(new WsConnection(socket), req);
  });
}

module.exports = { acceptKey, encodeFrameHeader, encodeFrame, FrameParser, WsConnection, attachWsServer };
