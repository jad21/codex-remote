// Objetivo: fijar el contrato browser de codecs y framing antes de integrarlo con app.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.resolve(__dirname, '../../../src/codex-web/protocol');
function loadClient(nativeFetch = async () => { throw new Error('native fetch fixture required'); }) {
  const context = { Uint8Array, ArrayBuffer, TextEncoder, TextDecoder, ReadableStream, Response, Headers, URL, Error, Math, Number, String, Object, JSON, fetch: nativeFetch, location: { href: 'http://localhost/' } };
  vm.createContext(context);
  for (const filename of ['third-party/protobuf.min.js', 'generated/codex-web-proto.js', 'client.cjs']) {
    vm.runInContext(fs.readFileSync(path.join(root, filename), 'utf8'), context, { filename });
  }
  return context.CodexWebProtocolClient;
}

// Objetivo: hacer que el método explícito del cliente use una sola capa de transporte Protobuf.
// Flujo: bridgeFetch público -> request protobuf una vez -> response protobuf -> resultado UI.
test('public bridgeFetch uses the captured native transport without recursively bridging', async () => {
  let client;
  let calls = 0;
  const nativeFetch = async (_url, init) => {
    calls += 1;
    assert.equal(new Headers(init.headers).get('Content-Type'), 'application/protobuf');
    const input = client.decode(client.types().AuthSessionRequest, init.body);
    assert.equal(input.code, '000042');
    return new Response(client.encode(client.types().AuthSessionResponse, { ok: true }), { headers: { 'Content-Type': 'application/protobuf' } });
  };
  client = loadClient(nativeFetch);
  const response = await client.bridgeFetch('/auth/session', { method: 'POST', body: JSON.stringify({ code: '000042' }) });
  assert.equal(calls, 1);
  assert.deepEqual(await response.json(), { ok: true });
});

test('delimited reader handles fragmented records and rejects malformed/oversized framing', () => {
  const client = loadClient();
  assert.ok(client, 'browser client exposes the generated protocol helpers');
  const types = client.types();
  const first = types.HistoryStreamRecord.encodeDelimited({ complete: {} }).finish();
  const reader = client.createDelimitedReader(types.HistoryStreamRecord, 64);
  assert.deepEqual(reader.push(first.subarray(0, 1)).length, 0);
  assert.equal(reader.push(first.subarray(1))[0].complete !== null, true);
  assert.throws(() => client.createDelimitedReader(types.HistoryStreamRecord, 2).push(Uint8Array.from([3, 0, 0, 0])), /limit/);
  assert.throws(() => client.createDelimitedReader(types.HistoryStreamRecord, 64).push(Uint8Array.from([0x80, 0x80, 0x80, 0x80, 0x10])), /limit|length/);
});

test('HTTP request and WebSocket envelope use generated codecs and preserve RPC IDs', () => {
  const client = loadClient();
  const types = client.types();
  const request = client.encode(types.HistoryRequest, { threadId: 't-1', cursor: 'c' });
  assert.equal(JSON.stringify(client.decode(types.HistoryRequest, request)), JSON.stringify({ threadId: 't-1', cursor: 'c' }));
  const frame = client.encodeRPC({ id: 7, method: 'thread/start', params: { threadId: 't-1' } });
  const rpc = client.decodeRPC(frame);
  assert.equal(rpc.id, 7);
  assert.equal(rpc.method, 'thread/start');
  assert.equal(rpc.params.threadId, 't-1');
});

// Objetivo: aceptar el ArrayBuffer que entrega el navegador para mensajes WebSocket binarios.
// ```mermaid
// flowchart LR
// A[Evento WebSocket] --> B[ArrayBuffer] --> C[Decodificar mensaje]
// ```
test('WebSocket decoder accepts browser ArrayBuffer frames', () => {
  const client = loadClient();
  const encoded = client.encodeRPC({ id: 7, result: { ready: true } });
  const frame = encoded.buffer.slice(encoded.byteOffset, encoded.byteOffset + encoded.byteLength);
  const result = client.decodeRPC(frame);
  assert.equal(result.id, 7);
  assert.equal(result.result.ready, true);
  const foreignFrame = vm.runInNewContext('input => { const copy = new Uint8Array(input.length); copy.set(input); return copy.buffer; }')(encoded);
  assert.equal(client.decodeRPC(foreignFrame).result.ready, true);
  const padded = new Uint8Array(encoded.length + 4);
  padded.set(encoded, 2);
  assert.equal(client.decodeRPC(padded.subarray(2, 2 + encoded.length)).result.ready, true);
});

test('RPC codec preserves unsafe IDs, decimal tokens and nested dynamic values losslessly', () => {
  const client = loadClient();
  const exact = new client.ExactNumber('1.2300');
  const request = { id: 9007199254740993n, method: 'future/call', params: { n: exact, nested: [null, { count: 9007199254740995n }] } };
  const encodedRequest = client.encodeRPC(request);
  const decoded = client.decodeRPC(encodedRequest, { preserveNumberTokens: true });
  assert.equal(decoded.id.json, '9007199254740993');
  assert.equal(decoded.params.n.json, '1.2300');
  assert.equal(decoded.params.nested[1].count.json, '9007199254740995');
  assert.equal(decoded.params.nested[0], null);
  const response = client.decodeRPC(client.encodeRPC({ id: decoded.id, result: { accepted: true } }), { preserveNumberTokens: true });
  assert.equal(response.id.toString(), '9007199254740993');
  assert.equal(response.result.accepted, true);
});

test('RPC result, error, null and audit metadata keep their domain semantics', () => {
  const client = loadClient();
  const request = { id: 'audit-1', method: 'turn/interrupt', params: { turnId: null }, _codexWebAudit: { source: 'composer_stop_button' } };
  const decodedRequest = client.decodeRPC(client.encodeRPC(request));
  assert.equal(decodedRequest.params.turnId, null);
  assert.equal(decodedRequest._codexWebAudit.source, 'composer_stop_button');
  const failed = client.decodeRPC(client.encodeRPC({ id: 'audit-1', error: { code: -32001, message: 'stopped', data: { retryable: false } } }));
  assert.equal(failed.error.code, -32001);
  assert.equal(failed.error.message, 'stopped');
  assert.equal(failed.error.data.retryable, false);
  const result = client.decodeRPC(client.encodeRPC({ id: 'audit-1', result: null }));
  assert.equal(result.result, null);
});

test('HTTP bridge sends typed Protobuf and adapts typed responses for current UI contracts', async () => {
  const client = loadClient();
  const types = client.types();
  const nativeFetch = async (_url, init) => {
    assert.equal(new Headers(init.headers).get('Content-Type'), 'application/protobuf');
    const request = client.decode(types.ThreadQuestionsRequest, init.body);
    assert.equal(request.threadId, 'thread-42');
    return new Response(client.encode(types.ThreadQuestionsResponse, { threadId: request.threadId, turnId: 'turn-7', pending: true }), { headers: { 'Content-Type': 'application/protobuf' } });
  };
  const response = await client.bridgeFetch('/api/thread-questions', { method: 'POST', body: JSON.stringify({ threadId: 'thread-42' }) }, nativeFetch);
  assert.equal(JSON.stringify(await response.json()), JSON.stringify({ threadId: 'thread-42', turnId: 'turn-7', pending: true }));
});

// Objetivo: conservar las fechas numéricas de todos los chats, no solo del primero.
// ```mermaid
// flowchart LR
// A[Lista Protobuf] --> B[Convertir cada chat] --> C[JSON de interfaz]
// ```
test('thread list converts safe timestamps for every item', async () => {
  const client = loadClient();
  const types = client.types();
  const payload = client.encode(types.ThreadListResponse, {
    data: [client.dynamicFrom({ id: 'one', updatedAt: 1760000000 }), client.dynamicFrom({ id: 'two', updatedAt: 1760000001 })],
  });
  const response = await client.bridgeFetch('/api/threads', { method: 'POST', body: '{}' }, async () => new Response(payload));
  const result = await response.json();
  assert.equal(result.data.length, 2);
  assert.equal(result.data[0].updatedAt, 1760000000);
  assert.equal(result.data[1].updatedAt, 1760000001);
});

test('access-code exchange crosses the browser boundary as typed Protobuf without exposing it in errors', async () => {
  const client = loadClient();
  const types = client.types();
  const nativeFetch = async (_url, init) => {
    assert.equal(new Headers(init.headers).get('Content-Type'), 'application/protobuf');
    assert.equal(new Headers(init.headers).get('Accept'), 'application/protobuf');
    assert.equal(client.decode(types.AuthSessionRequest, init.body).code, '000042');
    return new Response(client.encode(types.AuthSessionResponse, { ok: true }), { headers: { 'Content-Type': 'application/protobuf', 'Cache-Control': 'no-store' } });
  };
  const response = await client.bridgeFetch('/auth/session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: '000042' }),
  }, nativeFetch);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const rejected = await client.bridgeFetch('/auth/session', {
    method: 'POST', body: JSON.stringify({ code: '000042' }),
  }, async () => new Response(client.encode(types.ApiError, { code: 'invalid_access_code', message: 'access code rejected' }), { status: 401, headers: { 'Content-Type': 'application/protobuf' } }));
  assert.equal(rejected.status, 401);
  assert.deepEqual(await rejected.json(), { error: 'access code rejected' });
});

test('HTTP stream bridge forwards delimited raw history fragments without JSON reconstruction', async () => {
  const client = loadClient();
  const types = client.types();
  const inner = types.HistoryRecord.encodeDelimited({ value: client.dynamicFrom({ turn: { id: 'turn-1' } }) }).finish();
  const frames = [
    types.HistoryStreamRecord.encodeDelimited({ header: { nextCursor: 'cursor-2' } }).finish(),
    types.HistoryStreamRecord.encodeDelimited({ fragment: { data: inner } }).finish(),
    types.HistoryStreamRecord.encodeDelimited({ complete: {} }).finish(),
  ];
  const joined = new Uint8Array(frames.reduce((sum, frame) => sum + frame.length, 0));
  let offset = 0; for (const frame of frames) { joined.set(frame, offset); offset += frame.length; }
  const nativeFetch = async () => new Response(joined, { headers: { 'X-Codex-History-Cursor': 'cursor-2', 'X-Codex-History-Reset': '0' } });
  const response = await client.bridgeFetch('/api/history', { method: 'POST', body: JSON.stringify({ threadId: 'thread-1' }) }, nativeFetch);
  assert.equal(response.headers.get('X-Codex-History-Cursor'), 'cursor-2');
  assert.equal(await response.text(), '{"turn":{"id":"turn-1"}}\n');
});

test('empty history records with metadata only continue pulling until stream EOF', async () => {
  const client = loadClient();
  const types = client.types();
  const records = [
    types.HistoryStreamRecord.encodeDelimited({ header: { reset: false } }).finish(),
    types.HistoryStreamRecord.encodeDelimited({ complete: {} }).finish(),
  ];
  const nativeFetch = async () => new Response(new ReadableStream({
    start(controller) { for (const record of records) controller.enqueue(record); controller.close(); },
  }));
  const response = await client.bridgeFetch('/api/history', {
    method: 'POST', body: JSON.stringify({ threadId: 'thread-empty', cursor: '' }),
  }, nativeFetch);
  const outcome = await Promise.race([
    response.text(), new Promise((_, reject) => setTimeout(() => reject(new Error('empty history stream stalled after metadata-only record')), 250)),
  ]);
  assert.equal(outcome, '');
});

test('search stream emits empty result arrays for progress frames before first match', async () => {
  // Objetivo: mantener el contrato NDJSON que el renderer de búsqueda valida en cada progreso.
  const client = loadClient();
  const record = client.types().SearchStreamRecord;
  const first = record.encodeDelimited({ progress: { totalThreads: 1, scannedThreads: 0, done: false } }).finish();
  const last = record.encodeDelimited({ response: { results: [], total: 0 } }).finish();
  const bytes = new Uint8Array(first.length + last.length);
  bytes.set(first); bytes.set(last, first.length);
  const nativeFetch = async () => new Response(new ReadableStream({ start(controller) { controller.enqueue(bytes); controller.close(); } }), { headers: { 'Content-Type': 'application/protobuf-delimited' } });
  const response = await client.bridgeFetch('/api/search', { method: 'POST', body: JSON.stringify({ q: 'none' }) }, nativeFetch);
  const lines = (await response.text()).trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(lines, [
    { results: [], totalThreads: 1, done: false },
    { results: [], done: true },
  ]);
});

test('legacy UI JSON boundary refuses exact numbers instead of turning them into objects', () => {
  const client = loadClient();
  assert.throws(() => client.legacyStringify({ id: new client.ExactNumber('9007199254740993') }), /refusing lossy conversion/);
});

test('HTTP history bridge reassembles an inner Protobuf record across cursor requests', async () => {
  const client = loadClient();
  const types = client.types();
  const inner = types.HistoryRecord.encodeDelimited({ value: client.dynamicFrom({ item: { id: 'item-9', text: '🐝' } }) }).finish();
  const cut = Math.floor(inner.length / 2);
  const makePage = (fragment, nextCursor) => {
    const frames = [
      types.HistoryStreamRecord.encodeDelimited({ header: nextCursor ? { nextCursor } : {} }).finish(),
      types.HistoryStreamRecord.encodeDelimited({ fragment: { data: fragment } }).finish(),
      types.HistoryStreamRecord.encodeDelimited({ complete: {} }).finish(),
    ];
    const bytes = new Uint8Array(frames.reduce((n, part) => n + part.length, 0));
    let at = 0; for (const part of frames) { bytes.set(part, at); at += part.length; }
    return new Response(bytes);
  };
  let page = 0;
  const nativeFetch = async () => page++ === 0 ? makePage(inner.subarray(0, cut), 'cursor-next') : makePage(inner.subarray(cut), null);
  const first = await client.bridgeFetch('/api/history', { method: 'POST', body: JSON.stringify({ threadId: 'thread-frag' }) }, nativeFetch);
  assert.equal(await first.text(), '');
  const second = await client.bridgeFetch('/api/history', { method: 'POST', body: JSON.stringify({ threadId: 'thread-frag', cursor: 'cursor-next' }) }, nativeFetch);
  assert.equal(await second.text(), '{"item":{"id":"item-9","text":"🐝"}}\n');
});

test('HTTP history bridge fails explicitly when a JSON UI cannot safely represent an exact numeric token', async () => {
  const client = loadClient();
  const types = client.types();
  const inner = types.HistoryRecord.encodeDelimited({ value: client.dynamicFrom({ item: { id: new client.ExactNumber('9007199254740993') } }) }).finish();
  const outer = types.HistoryStreamRecord.encodeDelimited({ fragment: { data: inner } }).finish();
  const response = await client.bridgeFetch('/api/history', {
    method: 'POST', body: JSON.stringify({ threadId: 'thread-exact' }),
  }, async () => new Response(outer));
  await assert.rejects(response.text(), /refusing lossy conversion/);
});

test('tag API bridge encodes revisioned mutations and maps assignment snapshots', async () => {
  const client = loadClient();
  const types = client.types();
  let wireRequest;
  const nativeFetch = async (_url, init) => {
    wireRequest = init;
    return new Response(client.encode(types.TagsResponse, {
      storeId: 'store-a', revision: 4,
      tags: [{ id: 'tag-a', name: 'Trabajo', color: '#2288CC' }],
      assignments: [{ threadId: 'thread-a', tagIds: ['tag-a'] }],
      affectedConversations: 0,
    }));
  };
  const response = await client.bridgeFetch('/api/tags/assign', {
    method: 'PUT', body: JSON.stringify({ threadId: 'thread-a', tagIds: ['tag-a'], storeId: 'store-a', revision: 3 }),
  }, nativeFetch);
  assert.equal(new Headers(wireRequest.headers).get('Content-Type'), 'application/protobuf');
  const decoded = types.ThreadTagsRequest.decode(wireRequest.body);
  assert.equal(decoded.getThreadId?.() || decoded.threadId, 'thread-a');
  assert.equal(decoded.storeId, 'store-a');
  assert.equal(Number(decoded.revision), 3);
  assert.deepEqual(await response.json(), {
    storeId: 'store-a', revision: 4,
    tags: [{ id: 'tag-a', name: 'Trabajo', color: '#2288CC' }],
    assignments: { 'thread-a': ['tag-a'] }, affectedConversations: 0,
  });
});

test('upload keeps native multipart request and decodes Protobuf metadata response', async () => {
  const client = loadClient();
  const types = client.types();
  const form = { nativeMultipartFixture: true };
  const nativeFetch = async (_url, init) => {
    assert.equal(init.body, form);
    assert.equal(new Headers(init.headers).get('Accept'), 'application/protobuf');
    return new Response(client.encode(types.UploadResponse, { files: [{ image: true, mime: 'image/png', name: 'x.png', path: '/upload/x.png', size: 21, storedName: 'stored.png' }] }), { status: 201 });
  };
  const response = await client.bridgeFetch('/api/uploads', { method: 'POST', body: form }, nativeFetch);
  const value = await response.json();
  assert.equal(value.files[0].name, 'x.png');
  assert.equal(value.files[0].size, 21);
});

test('normal account limit decimals remain JavaScript Numbers in the UI event path', () => {
  const client = loadClient();
  const event = client.decodeRPC(client.encodeRPC({ method: 'account/rateLimits', params: { rateLimits: { primary: { usedPercent: 57.5, window: { limit: 0.5 } } } } }));
  assert.equal(typeof event.params.rateLimits.primary.usedPercent, 'number');
  assert.equal(event.params.rateLimits.primary.usedPercent, 57.5);
  assert.equal(event.params.rateLimits.primary.window.limit, 0.5);
  const exact = client.decodeRPC(client.encodeRPC({ method: 'example/future', params: { count: 9007199254740993n } }));
  assert.equal(exact.params.count.json, '9007199254740993');
});
