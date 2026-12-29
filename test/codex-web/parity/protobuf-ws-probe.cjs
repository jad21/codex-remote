// Objetivo: comprobar el subprotocolo binario con el cliente generado y daemon sintético.
const fs = require('node:fs');
const net = require('node:net');
const crypto = require('node:crypto');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '../../../src/codex-web/protocol');
global.protobuf = require(path.join(root, 'third-party/protobuf.min.js'));
vm.runInThisContext(fs.readFileSync(path.join(root, 'generated/codex-web-proto.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(root, 'client.cjs'), 'utf8'));

const base = new URL(process.argv[2]);
const socket = net.createConnection({ host: base.hostname, port: Number(base.port || 80) });
let pending = Buffer.alloc(0);
let upgraded = false;
let finished = false;
const timeout = setTimeout(() => fail(new Error('WebSocket protocol fixture timed out')), 8000);
const fail = (error) => {
  if (finished) return;
  finished = true;
  clearTimeout(timeout);
  process.stderr.write(`${error.stack || error}\n`);
  process.exitCode = 1;
  socket.destroy();
};

socket.on('connect', () => {
  const key = crypto.randomBytes(16).toString('base64');
  socket.write([
    'GET /ws HTTP/1.1', `Host: ${base.host}`, 'Connection: Upgrade', 'Upgrade: websocket',
    `Sec-WebSocket-Key: ${key}`, 'Sec-WebSocket-Version: 13',
    'Sec-WebSocket-Protocol: codexweb.protobuf.v1', `Origin: ${base.origin}`, '', '',
  ].join('\r\n'));
});

socket.on('data', (chunk) => {
  if (finished) return;
  pending = Buffer.concat([pending, chunk]);
  if (!upgraded) {
    const boundary = pending.indexOf('\r\n\r\n');
    if (boundary < 0) return;
    const headers = pending.subarray(0, boundary).toString('latin1');
    if (!/^HTTP\/1\.1 101\b/.test(headers) || !/Sec-WebSocket-Protocol: codexweb\.protobuf\.v1/i.test(headers)) {
      return fail(new Error(`WebSocket upgrade rejected: ${headers.split('\r\n', 1)[0]}`));
    }
    pending = pending.subarray(boundary + 4);
    upgraded = true;
    sendFrame(2, Buffer.from(CodexWebProtocolClient.encodeRPC({ id: 99, method: 'thread/list', params: {} })));
  }
  consumeFrames();
});
socket.on('error', fail);
socket.on('close', () => { if (!finished) fail(new Error('WebSocket closed before a binary reply')); });

function sendFrame(opcode, payload) {
  const mask = crypto.randomBytes(4);
  let header;
  if (payload.length < 126) {
    header = Buffer.from([0x80 | opcode, 0x80 | payload.length]);
  } else if (payload.length <= 0xffff) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode; header[1] = 0x80 | 126; header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode; header[1] = 0x80 | 127; header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  const masked = Buffer.from(payload);
  for (let index = 0; index < masked.length; index++) masked[index] ^= mask[index % 4];
  socket.write(Buffer.concat([header, mask, masked]));
}

function consumeFrames() {
  while (pending.length >= 2) {
    const opcode = pending[0] & 0x0f;
    const masked = (pending[1] & 0x80) !== 0;
    let length = pending[1] & 0x7f;
    let offset = 2;
    if (length === 126) {
      if (pending.length < 4) return;
      length = pending.readUInt16BE(2); offset = 4;
    } else if (length === 127) {
      if (pending.length < 10) return;
      const bigLength = pending.readBigUInt64BE(2);
      if (bigLength > BigInt(Number.MAX_SAFE_INTEGER)) return fail(new Error('WebSocket frame is too large'));
      length = Number(bigLength); offset = 10;
    }
    const maskLength = masked ? 4 : 0;
    if (pending.length < offset + maskLength + length) return;
    const mask = masked ? pending.subarray(offset, offset + 4) : null;
    offset += maskLength;
    const payload = Buffer.from(pending.subarray(offset, offset + length));
    pending = pending.subarray(offset + length);
    if (masked) for (let index = 0; index < payload.length; index++) payload[index] ^= mask[index % 4];
    if (opcode === 9) { sendFrame(10, payload); continue; }
    if (opcode === 8) return fail(new Error('WebSocket closed before a binary reply'));
    if (opcode !== 2) continue;
    try {
      const value = CodexWebProtocolClient.decodeRPC(payload);
      if (value.id !== 99) continue;
      finished = true;
      clearTimeout(timeout);
      process.stdout.write(JSON.stringify(value));
      socket.destroy();
      return;
    } catch (error) { return fail(error); }
  }
}
