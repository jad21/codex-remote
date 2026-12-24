const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

// Objetivo: los avisos no cubren el encabezado ni el menú móvil, incluso si el encabezado crece.
// Flujo: encabezado variable → aviso debajo → menú por encima sin bloquear su interacción.
test('agent toast remains below the header and behind the open sidebar', () => {
  const root = path.resolve(__dirname, '../..');
  const chrome = ['/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(fs.existsSync);
  assert.ok(chrome);
  const css = pathToFileURL(path.join(root,'vendor/sjtrny-codex-web/static/style.css')).href;
  const ownCss = pathToFileURL(path.join(root,'src/codex-web/workspaces.css')).href;
  const widget = fs.readFileSync(path.join(root,'src/codex-web/agents/widget.js'),'utf8');
  const html = `<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="${css}"><link rel="stylesheet" href="${ownCss}"><main class="shell"><aside class="sidebar open">Menú</aside><section id="chat" class="chat"><header class="topbar" style="height:100px">Header</header><section class="search-view" hidden><header class="search-topbar">Search</header></section></section></main><output id="result"></output><script>
  const agentTransitions={createAgentTransitions:()=>({completed:()=>[{threadId:'t',kind:'completed',title:'Test'}]})};
  const agentDismiss={shouldDismissToastGesture:()=>false};
  ${widget}
  agentStatusToasts.completed('t','turn','completed','Test',false,null);
  const header=document.querySelector('.topbar'), region=document.querySelector('.agent-toast-region'), menu=document.querySelector('.sidebar');
  document.querySelector('#result').textContent=JSON.stringify({below:region.getBoundingClientRect().top>=header.getBoundingClientRect().bottom,behind:innerWidth>760||Number(getComputedStyle(region).zIndex)<Number(getComputedStyle(menu).zIndex)});
  </script>`;
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'codex-toast-'));
  try { const file=path.join(temp,'test.html');fs.writeFileSync(file,html);
    for(const width of [390,1280]) {
      const out=execFileSync(chrome,['--headless','--no-sandbox','--disable-gpu',`--user-data-dir=${temp}/p${width}`,`--window-size=${width},844`,'--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:20000,stdio:['ignore','pipe','pipe']});
      const value=JSON.parse(out.match(/<output id="result">([^<]+)<\/output>/)[1]);
      assert.deepEqual(value,{below:true,behind:true});
    }
  } finally {fs.rmSync(temp,{recursive:true,force:true});}
});
