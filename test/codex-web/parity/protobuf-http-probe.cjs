// Objetivo: consultar el server Go sintético por el mismo bridge Protobuf usado en browser.
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.resolve(__dirname, '../../../src/codex-web/protocol');
global.protobuf = require(path.join(root, 'third-party/protobuf.min.js'));
vm.runInThisContext(fs.readFileSync(path.join(root, 'generated/codex-web-proto.js'), 'utf8'));
vm.runInThisContext(fs.readFileSync(path.join(root, 'client.cjs'), 'utf8'));

async function main() {
  const [base, route, method, payloadText = 'null', mode = 'json'] = process.argv.slice(2);
  global.location = { href: `${base}/` };
  let body = payloadText === 'null' ? undefined : JSON.parse(payloadText);
  let init = { method };
  if (route === '/api/uploads' && body) {
    const form = new FormData();
    form.append('files', new Blob([Buffer.from(body.dataBase64, 'base64')], { type: body.mime || 'application/octet-stream' }), body.name || 'fixture.bin');
    init.body = form;
  } else if (body !== undefined) init.body = JSON.stringify(body);
  let wireHeaders = {};
  const nativeFetch = async (url, options) => {
    const response = await fetch(new URL(url, base), options);
    wireHeaders = Object.fromEntries(response.headers.entries());
    return response;
  };
  const response = await CodexWebProtocolClient.bridgeFetch(route, init, nativeFetch);
  const text = await response.text();
  let value = null;
  try { value = response.headers.get('content-type')?.includes('ndjson') ? text.split('\n').filter(Boolean).map((line) => JSON.parse(line)) : JSON.parse(text); } catch { value = text; }
  if (mode === 'final' && Array.isArray(value) && route === '/api/search') {
    value = [...value].reverse().find((item) => item && Array.isArray(item.results)) || value;
  }
  const output = JSON.stringify({ status: response.status, headers: wireHeaders, value });
  process.stdout.write(`${output}\n`);
}
const timeout = setTimeout(() => { process.stderr.write('Protobuf HTTP browser fixture timed out\n'); process.exitCode = 1; }, 15000);
main().catch((error) => { process.stderr.write(`${error.stack || error}\n`); process.exitCode = 1; }).finally(() => clearTimeout(timeout));
