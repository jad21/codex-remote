const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

// Objetivo: ocultar el dato ausente y volver a mostrar el modelo real si llega posteriormente.
// Flujo: turno sin modelo → etiqueta oculta → metadato confirmado → etiqueta visible.
test('historical model label only appears when the turn model is known', () => {
  const script = fs.readFileSync(path.resolve(__dirname, '../../src/codex-web/generated/app.js'), 'utf8');
  const source = script.match(/function renderMessageModel\(entry\) \{[\s\S]*?\n\}/)?.[0];
  assert.ok(source);
  const label = {};
  const entry = { modelLabel: label, threadId: 't', turnId: '1' };
  const turn = {};
  const context = vm.createContext({ entry, turn, findCachedTurn: () => turn, cachedThread: () => ({}),
    validTurnModel: (value) => typeof value === 'string' && !!value.trim(),
    state: { turnModels: new Map() }, turnModelKey: () => 'key', chatSettingValueLabel: (_field, value) => value });
  new vm.Script(`${source}\nrenderMessageModel(entry)`).runInContext(context);
  assert.equal(label.hidden, true);
  assert.equal(label.textContent, '');
  turn.model = 'modelo-confirmado';
  new vm.Script('renderMessageModel(entry)').runInContext(context);
  assert.equal(label.hidden, false);
  assert.equal(label.textContent, 'modelo-confirmado');
  delete turn.model;
  context.state.turnModels.set('key', 'modelo-recordado');
  new vm.Script('renderMessageModel(entry)').runInContext(context);
  assert.equal(label.hidden, false);
  assert.equal(label.textContent, 'modelo-recordado');
});

// Objetivo: comprobar visualmente que el dato ausente no reserva espacio en móvil ni escritorio.
// Flujo: modelo ausente → elemento oculto → modelo confirmado → elemento visible.
test('model metadata hides without a value in a real browser', () => {
  const chrome = ['/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(fs.existsSync);
  assert.ok(chrome);
  const source = fs.readFileSync(path.resolve(__dirname, '../../src/codex-web/generated/app.js'), 'utf8')
    .match(/function renderMessageModel\(entry\) \{[\s\S]*?\n\}/)[0];
  const html = `<!doctype html><meta name="viewport" content="width=device-width"><span id="model"></span><output id="result"></output><script>
  const state={turnModels:new Map()}, turn={}; const validTurnModel=x=>typeof x==='string'&&!!x.trim();
  const cachedThread=()=>({}),findCachedTurn=()=>turn,turnModelKey=()=>'',chatSettingValueLabel=(_,x)=>x;
  ${source}
  const label=document.querySelector('#model'), entry={modelLabel:label,threadId:'t',turnId:'1'};
  renderMessageModel(entry);const hidden=getComputedStyle(label).display==='none';
  turn.model='modelo';renderMessageModel(entry);
  document.querySelector('#result').textContent=JSON.stringify({hidden,shown:getComputedStyle(label).display!=='none',text:label.textContent});
  </script>`;
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'codex-model-'));
  try { const file=path.join(temp,'test.html');fs.writeFileSync(file,html);
    for(const width of [390,1280]) {
      const out=execFileSync(chrome,['--headless','--no-sandbox','--disable-gpu',`--user-data-dir=${temp}/p${width}`,`--window-size=${width},844`,'--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']});
      assert.deepEqual(JSON.parse(out.match(/<output id="result">([^<]+)<\/output>/)[1]),{hidden:true,shown:true,text:'modelo'});
    }
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
});
