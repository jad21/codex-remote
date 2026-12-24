const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const domain = require('../../src/codex-web/themes/model.cjs');

// Objetivo: una selección en un dispositivo se recupera en otro sin depender de su almacenamiento local.
// Flujo: navegador A migra y selecciona → base compartida → navegador B restaura.
test('theme widget restores a shared preference across independent browsers', async () => {
  let shared = null;
  const fetch = async (url, options = {}) => {
    if (url === '/api/themes') return {ok:true, json:async () => ({themes:[],fallback:'dark',invalidCount:0})};
    if (options.method === 'PUT') shared = JSON.parse(options.body).theme;
    if (options.method === 'POST' && shared === null) shared = JSON.parse(options.body).theme;
    return {ok:true,json:async () => ({theme:shared})};
  };
  function browser(initial) {
    const data = new Map(initial ? [['codex-web-theme-v1', initial]] : []);
    const storage = {getItem:key=>data.get(key) ?? null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
    const window = {localStorage:storage,matchMedia:()=>({matches:false,addEventListener(){}}),addEventListener(){}};
    const document = {documentElement:{style:{removeProperty(){},setProperty(){}},dataset:{}},
      createElement:()=>({setAttribute(){},textContent:''}),getElementById:()=>({after(){}})};
    const context = {window,document,fetch,CodexThemeDomain:domain,console,CodexTheme:{setPreference(){}}};
    const code = fs.readFileSync(require.resolve('../../src/codex-web/themes/widget.js'), 'utf8');
    vm.runInNewContext(code, context);
    return context;
  }
  const settle = async () => { for (let i=0;i<8;i++) await new Promise(resolve=>setImmediate(resolve)); };
  const first = browser('dark');
  await settle();
  assert.equal(shared, 'dark');
  first.CodexTheme.setPreference('light');
  await settle();
  assert.equal(shared, 'light');
  const second = browser(null);
  await settle();
  assert.equal(second.CodexTheme.preference(), 'light');
});
