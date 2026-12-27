// Objetivo: exponer codecs HTTP/WS y framing delimitado usando exclusivamente bindings generados.
(function attachProtocolClient(global) {
  'use strict';
  const root = global.protobuf.roots.CodexWebProto.codexweb.v1;
  const maxMessageBytes = 16 * 1024 * 1024;
  class ExactNumber {
    constructor(json) {
      if (typeof json !== 'string' || !/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(json)) throw new TypeError('Invalid exact JSON number');
      this.json = json;
    }
    toString() { return this.json; }
  }

  function encode(type, value) {
    const message = type.fromObject(value || {});
    const problem = type.verify(message);
    if (problem) throw new TypeError(`Invalid Protobuf value: ${problem}`);
    return type.encode(message).finish();
  }

  function decode(type, bytes) {
    // El navegador puede entregar buffers de otro realm; protobuf requiere bytes locales.
    let input = bytes;
    if (Object.prototype.toString.call(bytes) === '[object ArrayBuffer]') input = new Uint8Array(bytes);
    else if (ArrayBuffer.isView(bytes) && !(bytes instanceof Uint8Array)) input = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const message = type.decode(input);
    return type.toObject(message, { longs: String, enums: String, bytes: Uint8Array, oneofs: true });
  }

  function dynamicFrom(value) {
    if (value === null) return { nullValue: 1 };
    if (typeof value === 'boolean') return { boolValue: value };
    if (typeof value === 'string') return { stringValue: value };
    if (typeof value === 'number' && Number.isFinite(value)) return { numberJson: String(value) };
    if (typeof value === 'bigint') return { numberJson: String(value) };
    if (value instanceof ExactNumber) return { numberJson: value.json };
    if (Array.isArray(value)) return { arrayValue: { values: value.map(dynamicFrom) } };
    if (typeof value === 'object') {
      const fields = {};
      for (const [key, child] of Object.entries(value)) fields[key] = dynamicFrom(child);
      return { objectValue: { fields } };
    }
    throw new TypeError('Unsupported dynamic JSON value');
  }

  function dynamicTo(value, preserveNumberTokens = false) {
    if (!value) return undefined;
    if (Object.prototype.hasOwnProperty.call(value, 'nullValue')) return null;
    if (Object.prototype.hasOwnProperty.call(value, 'boolValue')) return value.boolValue;
    if (Object.prototype.hasOwnProperty.call(value, 'numberJson')) {
      const raw = value.numberJson;
      if (!preserveNumberTokens) {
        if (/^-?(?:0|[1-9]\d*)$/.test(raw)) {
          try { const integer = BigInt(raw); if (integer >= BigInt(Number.MIN_SAFE_INTEGER) && integer <= BigInt(Number.MAX_SAFE_INTEGER)) return Number(raw); } catch {}
        }
        if (/[.eE]/.test(raw)) { const number = Number(raw); if (Number.isFinite(number)) return number; }
      }
      return new ExactNumber(raw);
    }
    if (Object.prototype.hasOwnProperty.call(value, 'stringValue')) return value.stringValue;
    if (Object.prototype.hasOwnProperty.call(value, 'arrayValue')) return (value.arrayValue.values || []).map((item) => dynamicTo(item, preserveNumberTokens));
    if (Object.prototype.hasOwnProperty.call(value, 'objectValue')) {
      const result = {};
      for (const [key, child] of Object.entries(value.objectValue.fields || {})) result[key] = dynamicTo(child, preserveNumberTokens);
      return result;
    }
    throw new TypeError('Invalid dynamic Protobuf value');
  }

  function idObject(id) {
    if (typeof id === 'string') return { stringValue: id };
    if (typeof id === 'number' && Number.isFinite(id)) return { numberJson: String(id) };
    if (typeof id === 'bigint') return { numberJson: String(id) };
    if (id instanceof ExactNumber) return { numberJson: id.json };
    throw new TypeError('RPC id must be a finite number or string');
  }

  function idValue(id) {
    if (Object.prototype.hasOwnProperty.call(id || {}, 'stringValue')) return id.stringValue;
    if (Object.prototype.hasOwnProperty.call(id || {}, 'numberJson')) {
      const number = Number(id.numberJson);
      return Number.isSafeInteger(number) && String(number) === id.numberJson ? number : new ExactNumber(id.numberJson);
    }
    throw new TypeError('RPC envelope is missing a valid id');
  }

  function encodeRPC(message) {
    const payload = { version: 1 };
    if (message.method && message.id !== undefined) {
      payload.request = { id: idObject(message.id), method: message.method, params: dynamicFrom(message.params ?? {}) };
      if (message._codexWebAudit !== undefined) payload.request.auditMetadata = dynamicFrom(message._codexWebAudit);
    } else if (message.method) {
      payload.notification = { method: message.method, params: dynamicFrom(message.params ?? {}) };
    } else if (message.id !== undefined && Object.prototype.hasOwnProperty.call(message, 'result')) {
      payload.response = { id: idObject(message.id), result: dynamicFrom(message.result) };
    } else if (message.id !== undefined && Object.prototype.hasOwnProperty.call(message, 'error')) {
      const error = message.error || {};
      let codeJson;
      if (error.code instanceof ExactNumber) codeJson = error.code.json;
      else if (typeof error.code === 'number' && Number.isFinite(error.code)) codeJson = String(error.code);
      else if (typeof error.code === 'string') codeJson = JSON.stringify(error.code);
      else throw new TypeError('RPC error code must be a JSON number or string');
      payload.response = { id: idObject(message.id), error: { codeJson, message: String(error.message || ''), data: error.data === undefined ? undefined : dynamicFrom(error.data) } };
    } else {
      throw new TypeError('Unsupported RPC message shape');
    }
    return encode(root.WebSocketEnvelope, payload);
  }

  function decodeJSONScalar(raw) {
    if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(raw)) return dynamicTo({ numberJson: raw });
    try { const value = JSON.parse(raw); if (typeof value === 'string') return value; } catch {}
    throw new TypeError('Invalid JSON-RPC error code');
  }

  function decodeRPC(bytes, options = {}) {
    const envelope = decode(root.WebSocketEnvelope, bytes);
    if (envelope.version !== 1) throw new TypeError('Unsupported WebSocket protocol version');
    if (envelope.request) {
      const request = { id: idValue(envelope.request.id), method: envelope.request.method, params: dynamicTo(envelope.request.params, options.preserveNumberTokens) };
      if (envelope.request.auditMetadata !== undefined) request._codexWebAudit = dynamicTo(envelope.request.auditMetadata);
      return request;
    }
    if (envelope.notification) return { method: envelope.notification.method, params: dynamicTo(envelope.notification.params, options.preserveNumberTokens) };
    if (envelope.localEvent) return { method: envelope.localEvent.method, params: dynamicTo(envelope.localEvent.params, options.preserveNumberTokens) };
    if (envelope.response) {
      const message = { id: idValue(envelope.response.id) };
      if (envelope.response.result !== undefined) message.result = dynamicTo(envelope.response.result, options.preserveNumberTokens);
      else if (envelope.response.error) {
        message.error = { code: decodeJSONScalar(envelope.response.error.codeJson), message: envelope.response.error.message };
        if (envelope.response.error.data !== undefined) message.error.data = dynamicTo(envelope.response.error.data, options.preserveNumberTokens);
      } else throw new TypeError('RPC response has no outcome');
      return message;
    }
    if (envelope.error) return { method: 'codex-web/error', params: { code: envelope.error.code, message: envelope.error.message } };
    throw new TypeError('WebSocket envelope has no payload');
  }

  function createDelimitedReader(type, maxBytes = maxMessageBytes) {
    if (!Number.isInteger(maxBytes) || maxBytes <= 0) throw new RangeError('Invalid Protobuf record limit');
    let pending = new Uint8Array(0);
    let ended = false;
    return {
      push(chunk) {
        if (ended) throw new Error('Delimited stream already ended');
        const part = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
        if (part.length + pending.length > maxBytes + 5) throw new RangeError('Delimited input chunk exceeds receive limit');
        const joined = new Uint8Array(pending.length + part.length);
        joined.set(pending); joined.set(part, pending.length); pending = joined;
        const records = [];
        let offset = 0;
        while (offset < pending.length) {
          let size = 0; let multiplier = 1; let prefix = 0; let complete = false;
          while (offset + prefix < pending.length && prefix < 5) {
            const byte = pending[offset + prefix++];
            if (prefix === 5 && (byte & 0xf0) !== 0) throw new Error('Invalid Protobuf frame length');
            size += (byte & 0x7f) * multiplier;
            if (size > maxBytes) throw new RangeError('Protobuf record exceeds limit');
            if ((byte & 0x80) === 0) { complete = true; break; }
            multiplier *= 128;
          }
          if (!complete) {
            if (prefix >= 5) throw new Error('Invalid Protobuf frame length');
            break;
          }
          if (size > maxBytes) throw new RangeError('Protobuf record exceeds limit');
          if (pending.length - offset - prefix < size) break;
          const frame = pending.subarray(offset + prefix, offset + prefix + size);
          records.push(type.decode(frame));
          offset += prefix + size;
        }
        pending = pending.slice(offset);
        return records;
      },
      finish() {
        ended = true;
        if (pending.length) throw new Error('Truncated Protobuf stream');
      },
    };
  }


  function httpRoute(path, method) {
    const routes = {
      'POST /auth/session': { request: root.AuthSessionRequest, response: root.AuthSessionResponse },
      'GET /api/config': { response: root.PublicConfig, map: mapPublicConfig },
      // El índice de map no debe interpretarse como la opción de preservar tokens numéricos.
      'POST /api/threads': { request: root.ThreadListRequest, response: root.ThreadListResponse, map: (value) => ({ data: (value.data || []).map((item) => dynamicTo(item)), nextCursor: value.nextCursor || null }) },
      'POST /api/thread-questions': { request: root.ThreadQuestionsRequest, response: root.ThreadQuestionsResponse, map: (value) => ({ ...value, turnId: value.turnId || null, pending: Boolean(value.pending) }) },
      'POST /api/history': { request: root.HistoryRequest, stream: root.HistoryStreamRecord, kind: 'history' },
      'POST /api/search': { request: root.SearchRequest, stream: root.SearchStreamRecord, kind: 'search' },
      'POST /api/uploads': { response: root.UploadResponse, map: mapUploadResponse },
      'GET /api/pins': { response: root.PinsResponse, map: mapPins },
      'PUT /api/pins': { request: root.PinUpdateRequest, response: root.PinsResponse, map: mapPins },
      'POST /api/pins/migrate': { request: root.PinMigrationRequest, response: root.PinsResponse, map: mapPins },
      'GET /api/tags': { response: root.TagsResponse, map: mapTags },
      'POST /api/tags': { request: root.TagCreateRequest, response: root.TagsResponse, map: mapTags },
      'PUT /api/tags': { request: root.TagUpdateRequest, response: root.TagsResponse, map: mapTags },
      'DELETE /api/tags': { request: root.TagDeleteRequest, response: root.TagsResponse, map: mapTags },
      'PUT /api/tags/assign': { request: root.ThreadTagsRequest, response: root.TagsResponse, map: mapTags },
      'GET /api/themes': { response: root.ThemesResponse },
      'GET /api/preferences/theme': { response: root.ThemePreference, map: mapThemePreference },
      'PUT /api/preferences/theme': { request: root.ThemePreference, response: root.ThemePreference, map: mapThemePreference },
      'POST /api/preferences/theme/migrate': { request: root.ThemePreference, response: root.ThemePreference, map: mapThemePreference },
      'GET /api/preferences/sound': { response: root.SoundPreference },
      'PUT /api/preferences/sound': { request: root.SoundPreference, response: root.SoundPreference },
      'GET /api/preferences/sound/volume': { response: root.SoundVolumes },
      'PUT /api/preferences/sound/volume': { request: root.SoundVolumeRequest, response: root.SoundVolumes },
    };
    return routes[`${method} ${path}`] || null;
  }

  function safeIntegerValue(value) {
    const integer = BigInt(value || '0');
    return integer >= BigInt(Number.MIN_SAFE_INTEGER) && integer <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(integer) : new ExactNumber(String(integer));
  }

  function mapPublicConfig(value) {
    return { ...value, chatDefaults: dynamicTo(value.chatDefaults), historyChunkBytes: safeIntegerValue(value.historyChunkBytes),
      uploads: value.uploads ? { maxBytes: safeIntegerValue(value.uploads.maxBytes), maxFiles: value.uploads.maxFiles,
        maxTotalBytes: safeIntegerValue(value.uploads.maxTotalBytes) } : null };
  }

  function mapPins(value) {
    const revision = Number(value.revision || 0);
    return { storeId: value.storeId || '', revision: Number.isSafeInteger(revision) ? revision : value.revision, threadIds: value.threadIds || [] };
  }

  function mapTags(value) {
    const assignments = {};
    for (const item of value.assignments || []) assignments[item.threadId] = item.tagIds || [];
    const revision = Number(value.revision || 0);
    return { storeId: value.storeId || '', revision: Number.isSafeInteger(revision) ? revision : value.revision,
      tags: value.tags || [], assignments, affectedConversations: value.affectedConversations || 0 };
  }

  function mapUploadResponse(value) {
    return { files: (value.files || []).map((file) => {
      const size = BigInt(file.size || '0');
      return { ...file, image: Boolean(file.image), size: size >= BigInt(Number.MIN_SAFE_INTEGER) && size <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(size) : new ExactNumber(String(size)) };
    }) };
  }

  function mapThemePreference(value) {
    return value.themeId ? { themeId: value.themeId } : {};
  }

  function mapHttpResponse(route, bytes) {
    const value = decode(route.response, bytes);
    return route.map ? route.map(value) : value;
  }

  const historyAssemblers = new Map();

  function streamRecordToJSON(kind, record) {
    if (kind === 'history') return record;
    if (record.error) return { error: record.error.message };
    if (record.progress) return { ...record.progress, results: record.progress.results || [], done: Boolean(record.progress.done) };
    if (record.response) return { ...record.response, results: record.response.results || [], done: true };
    return null;
  }

  function legacyStringify(value) {
    const visit = (item, path) => {
      if (item instanceof ExactNumber) throw new TypeError(`UI JSON boundary cannot represent exact number at ${path}; refusing lossy conversion`);
      if (Array.isArray(item)) item.forEach((child, index) => visit(child, `${path}[${index}]`));
      else if (item && typeof item === 'object') for (const [key, child] of Object.entries(item)) visit(child, `${path}.${key}`);
    };
    visit(value, '$');
    return JSON.stringify(value);
  }

  function streamResponse(response, route, requestBody = {}) {
    if (!response.body) return response;
    const source = response.body.getReader();
    const decoder = createDelimitedReader(route.stream, maxMessageBytes);
    const encoder = new TextEncoder();
    const historyThread = requestBody.threadId || '';
    let historyReader = route.kind === 'history' ? historyAssemblers.get(historyThread) : null;
    let historyHasMore = false;
    const output = new ReadableStream({
      async pull(controller) {
        try {
          for (;;) {
            const next = await source.read();
            const records = next.done ? [] : decoder.push(next.value);
            if (next.done) decoder.finish();
            let delivered = false;
            for (const record of records) {
              const payload = streamRecordToJSON(route.kind, route.stream.toObject(record, { longs: String, bytes: Uint8Array, oneofs: true }));
              if (route.kind === 'history') {
                if (payload?.header) {
                  historyHasMore = Boolean(payload.header.nextCursor);
                  if (!requestBody.cursor || payload.header.reset || !historyReader) historyReader = createDelimitedReader(root.HistoryRecord, maxMessageBytes);
                  historyAssemblers.set(historyThread, historyReader);
                } else if (payload?.fragment) {
                  if (!historyReader) historyReader = createDelimitedReader(root.HistoryRecord, maxMessageBytes);
                  for (const inner of historyReader.push(payload.fragment.data)) {
                    const value = root.HistoryRecord.toObject(inner, { longs: String, bytes: Uint8Array, oneofs: true }).value;
                    controller.enqueue(encoder.encode(`${legacyStringify(dynamicTo(value))}\n`));
                    delivered = true;
                  }
                } else if (payload?.error) {
                  controller.enqueue(encoder.encode(`${legacyStringify({ error: payload.error.message })}\n`));
                  delivered = true;
                } else if (payload?.complete && !historyHasMore) {
                  historyReader?.finish();
                  historyAssemblers.delete(historyThread);
                }
              } else if (payload !== null) {
                controller.enqueue(encoder.encode(`${legacyStringify(payload)}\n`));
                delivered = true;
              }
            }
            if (next.done) { controller.close(); return; }
            if (delivered) return;
          }
        } catch (error) { controller.error(error); }
      },
      cancel(reason) { return source.cancel(reason); },
    });
    const headers = new Headers(response.headers);
    headers.set('Content-Type', 'application/x-ndjson; charset=utf-8');
    return new Response(output, { status: response.status, statusText: response.statusText, headers });
  }

  async function bridgeFetch(url, init = {}, nativeFetch = global.fetch.bind(global)) {
    const parsed = new URL(typeof url === 'string' ? url : url.url, global.location?.href || 'http://localhost/');
    const method = (init.method || (typeof url !== 'string' ? url.method : '') || 'GET').toUpperCase();
    const route = httpRoute(parsed.pathname, method);
    if (!route) return nativeFetch(url, init);
    let request = init;
    let requestBody = {};
    if (route.request) {
      let body = {};
      if (init.body) {
        if (typeof init.body !== 'string') throw new TypeError('Protobuf API requests require a JSON object at the UI adapter boundary');
        body = JSON.parse(init.body);
      }
      requestBody = body;
      const headers = new Headers(init.headers || (typeof url !== 'string' ? url.headers : undefined));
      headers.set('Content-Type', 'application/protobuf');
      headers.set('Accept', route.stream ? 'application/protobuf-delimited' : 'application/protobuf');
      request = { ...init, method, headers, body: encode(route.request, body) };
    } else {
      const headers = new Headers(init.headers || (typeof url !== 'string' ? url.headers : undefined));
      headers.set('Accept', route.stream ? 'application/protobuf-delimited' : 'application/protobuf');
      request = { ...init, method, headers };
    }
    const response = await nativeFetch(typeof url === 'string' ? parsed.pathname + parsed.search : url, request);
    if (route.stream && response.ok) return streamResponse(response, route, requestBody);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      try { const error = decode(root.ApiError, bytes); message = error.message || message; } catch {}
      const headers = new Headers(response.headers); headers.set('Content-Type', 'application/json; charset=utf-8');
      return new Response(JSON.stringify({ error: message }), { status: response.status, statusText: response.statusText, headers });
    }
    const value = mapHttpResponse(route, bytes);
    const headers = new Headers(response.headers); headers.set('Content-Type', 'application/json; charset=utf-8');
    return new Response(legacyStringify(value), { status: response.status, statusText: response.statusText, headers });
  }

  let browserBridgeFetch = bridgeFetch;
  if (typeof global.fetch === 'function' && !global.fetch.__codexWebProtobuf) {
    const nativeFetch = global.fetch.bind(global);
    const bridge = (url, init) => bridgeFetch(url, init, nativeFetch);
    bridge.__codexWebProtobuf = true;
    browserBridgeFetch = bridge;
    global.fetch = bridge;
  } else if (typeof global.fetch === 'function') {
    browserBridgeFetch = global.fetch.bind(global);
  }

  global.CodexWebProtocolClient = {
    types: () => root,
    encode,
    decode,
    encodeRPC,
    decodeRPC,
    createDelimitedReader,
    maxMessageBytes,
    dynamicFrom,
    dynamicTo,
    ExactNumber,
    bridgeFetch: (url, init, nativeFetch) => nativeFetch
      ? bridgeFetch(url, init, nativeFetch)
      : browserBridgeFetch(url, init),
    legacyStringify,
  };
})(globalThis);
