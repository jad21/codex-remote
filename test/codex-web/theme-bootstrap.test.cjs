const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

// Objetivo: restaurar la última paleta válida antes del primer render sin depender de la red.
// Flujo: ID guardado + caché coincidente → colores y modo; caché ajena o insegura → ignorar.
test('bootstrap applies only the matching safe cached palette', () => {
  const code=fs.readFileSync(require.resolve('../../src/codex-web/themes/bootstrap.js'),'utf8');
  function run(id, cache) {
    const stored=new Map([['codex-web-theme-v1',id],['codex-web-theme-palette-v1',JSON.stringify(cache)]]);
    const properties={}; const document={documentElement:{dataset:{theme:'light'},style:{setProperty:(key,val)=>{properties[key]=val}}}};
    const localStorage={getItem:key=>stored.get(key) ?? null};
    vm.runInNewContext(code,{document,localStorage});
    return {properties,mode:document.documentElement.dataset.theme};
  }
  const cache={id:'monokai',mode:'dark',colors:{'--page-bg':'#272822','--text':'#ffffff'}};
  assert.deepEqual(run('monokai',cache),{mode:'dark',properties:{'--page-bg':'#272822','--text':'#ffffff'}});
  assert.deepEqual(run('light',cache),{mode:'light',properties:{}});
  assert.deepEqual(run('monokai',{...cache,colors:{'--page-bg':'url(evil)','--text':'#ffffff'}}),{mode:'light',properties:{}});
});

// Objetivo: guardar una paleta real y recuperarla sin esperar el catálogo al recargar.
// Flujo: selección personalizada → caché validada → bootstrap previo a la interfaz.
test('a selected custom theme is cached for the next first paint', async () => {
  const domain=require('../../src/codex-web/themes/model.cjs');
  const data=new Map();
  const storage={getItem:key=>data.get(key) ?? null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
  const theme={id:'monokai',name:'Monokai',mode:'dark',colors:Object.fromEntries(domain.colorTokens.map(token=>[token,'#272822']))};
  const window={localStorage:storage,matchMedia:()=>({matches:false,addEventListener(){}}),addEventListener(){}};
  const makeDocument=()=>({documentElement:{dataset:{theme:'light'},style:{setProperty(){},removeProperty(){}}},createElement:()=>({setAttribute(){}}),getElementById:()=>({after(){}})});
  const document=makeDocument();
  const fetch=async url=>({ok:true,json:async()=>url==='/api/themes'?{themes:[theme],fallback:'dark'}:{theme:null}});
  const context={window,document,fetch,CodexThemeDomain:domain,console,CodexTheme:{setPreference(){}}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../../src/codex-web/themes/widget.js'),'utf8'),context);
  for(let i=0;i<6;i++) await new Promise(resolve=>setImmediate(resolve));
  context.CodexTheme.setPreference('monokai');
  assert.ok(data.get('codex-web-theme-palette-v1'));
  const applied={}; const nextDocument=makeDocument();
  nextDocument.documentElement.style.setProperty=(key,value)=>{applied[key]=value};
  vm.runInNewContext(fs.readFileSync(require.resolve('../../src/codex-web/themes/bootstrap.js'),'utf8'),{document:nextDocument,localStorage:storage});
  assert.equal(nextDocument.documentElement.dataset.theme,'dark');
  assert.equal(applied['--page-bg'],'#272822');
});

// Objetivo: el script legacy posterior no debe revertir el modo de la paleta restaurada.
// Flujo: caché clara → bootstrap temprano → legacy → primera pintura clara.
test('bootstrap seeds the legacy mode before the first upstream script', () => {
  const values=new Map([
    ['codex-web-theme-selection-v2','solarized-light'], ['codex-web-theme-v1','dark'],
    ['codex-web-theme-palette-v1',JSON.stringify({id:'solarized-light',mode:'light',colors:{'--page-bg':'#fdf6e3','--text':'#002b36'}})],
  ]);
  const localStorage={getItem:key=>values.get(key) ?? null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
  const document={documentElement:{dataset:{},style:{setProperty(){}}}};
  const window={matchMedia:()=>({matches:true,addEventListener(){}})};
  const context=vm.createContext({document,localStorage,window});
  vm.runInContext(fs.readFileSync(require.resolve('../../src/codex-web/themes/bootstrap.js'),'utf8'),context);
  vm.runInContext(fs.readFileSync(require.resolve('../../vendor/sjtrny-codex-web/static/theme.js'),'utf8'),context);
  assert.equal(values.get('codex-web-theme-v1'),'light');
  assert.equal(values.get('codex-web-theme-selection-v2'),'solarized-light');
  assert.equal(document.documentElement.dataset.theme,'light');
});
