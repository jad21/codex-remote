// Objetivo: verificar el gesto de borde sin navegar ni alterar sesiones reales.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');

test('deslizar desde el borde derecho abre listo y conserva el borrador', { timeout: 60000 }, async (t) => {
  // Criterio: un gesto horizontal navega una vez; tap y scroll vertical no navegan.
  // ```mermaid
  // flowchart LR
  //   G[gesto de borde] --> D{horizontal válido?}
  //   D -->|sí| N[siguiente listo]
  //   D -->|no| X[conservar vista]
  // ```
  const browser=await chromium.launch({executablePath:['/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(fs.existsSync),headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:800},isMobile:true,hasTouch:true});
  await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><textarea id="draft">borrador conservado</textarea><div id="edge" style="position:fixed;right:0;top:0;width:24px;height:100%;touch-action:pan-y"></div>');
  await page.addScriptTag({path:path.resolve(__dirname,'../../src/codex-web/threads/navigation.cjs')});
  await page.evaluate(() => {
    window.calls=[];
    threadNavigationDomain.mountNextSessionSwipe({edge:document.querySelector('#edge'),win:window,
      getEnabled:()=>true,getCurrent:()=> 'a',getEntries:()=>[{id:'a',key:'active'},{id:'b',key:'ready'}],
      onNavigate:async id=>window.calls.push(id)});
  });
  const gesture=async (x,y) => page.evaluate(({x,y})=>{
    const edge=document.querySelector('#edge');
    for(const [type,cx,cy] of [['pointerdown',382,200],['pointermove',x,y],['pointerup',x,y]])
      edge.dispatchEvent(new PointerEvent(type,{pointerId:7,pointerType:'touch',isPrimary:true,button:0,bubbles:true,clientX:cx,clientY:cy}));
  },{x,y});
  await gesture(300,205);
  assert.deepEqual(await page.evaluate(()=>window.calls),['b']);
  assert.equal(await page.locator('#draft').inputValue(),'borrador conservado');
  await gesture(378,210);
  await gesture(375,300);
  assert.deepEqual(await page.evaluate(()=>window.calls),['b']);
});
