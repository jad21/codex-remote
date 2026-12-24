const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

// Objetivo: comprobar controles nativos, líneas de diff y estados en un DOM real adaptable.
// Flujo: comando/diff sintéticos → resumen compacto → clic para mostrar detalle.
test('compact command and diff details work in mobile and desktop browser layouts', () => {
  const root = path.resolve(__dirname, '../../src/codex-web');
  const chrome = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((candidate) => fs.existsSync(candidate));
  assert.ok(chrome, 'Chromium is required for the real-DOM fixture');
  const domain = fs.readFileSync(path.join(root, 'threads/activity.cjs'), 'utf8');
  const dom = fs.readFileSync(path.join(root, 'threads/activity-dom.cjs'), 'utf8');
  const css = pathToFileURL(path.join(root, 'workspaces.css')).href;
  const html = `<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="${css}"><style>:root{--muted:#aabbcc;--control-bg:#112233}</style><body><output id="result"></output><script>${domain}\n${dom}
    function activity() { const el=document.createElement('details'); el.className='activity tool-activity'; el.innerHTML='<summary><span class="activity-title"></span></summary><pre></pre>'; document.body.append(el); return el; }
    const command=activity(); const p=CodexThreadActivity.commandPresentation({command:'echo ok',status:'completed',exitCode:0,aggregatedOutput:'ok'.repeat(180)+'\\nmore'});
    command.querySelector('.activity-title').textContent=p.title; command.querySelector('pre').textContent=p.output;
    CodexThreadActivityDOM.renderCompactTool(command,{kind:'command',...p},document);
    const files=activity(); const f=CodexThreadActivity.fileChangesPresentation({changes:[{path:'example.go',diff:'-old\\n+new'+ 'x'.repeat(350)}]});
    CodexThreadActivityDOM.renderCompactTool(files,{kind:'files',...f},document);
    const long=activity(); const longText='line one\\n'+'x'.repeat(300)+'\\nline three'; const l=CodexThreadActivity.commandPresentation({command:longText,status:'inProgress'});
    long.querySelector('.activity-title').textContent=l.title; long.querySelector('pre').textContent=l.details;
    CodexThreadActivityDOM.renderCompactTool(long,{kind:'command',...l},document);
    const previewClamp=getComputedStyle(command.querySelector('.tool-preview')).webkitLineClamp;
    const commandPreview=command.querySelector('.tool-preview');
    const commandPreviewScroll=commandPreview.scrollWidth>commandPreview.clientWidth;
    const scrollbarWidth=getComputedStyle(commandPreview).scrollbarWidth;
    const scrollbarColor=getComputedStyle(commandPreview).scrollbarColor;
    const globalScroll=document.createElement('div'); globalScroll.style.cssText='width:100px;height:30px;overflow:auto';
    globalScroll.textContent='Contenido global'; document.body.append(globalScroll);
    const globalScrollbarWidth=getComputedStyle(globalScroll).scrollbarWidth;
    document.documentElement.style.setProperty('--muted','#334455');
    const globalThemeColor=getComputedStyle(globalScroll).scrollbarColor;
    const commandWhiteSpace=getComputedStyle(command.querySelector('pre')).whiteSpace;
    const diffPreview=files.querySelector('.tool-diff-preview');
    const diffScroll=diffPreview.scrollWidth>diffPreview.clientWidth;
    const diffWhiteSpace=getComputedStyle(files.querySelector('.diff-added')).whiteSpace;
    command.querySelector('summary').click(); files.querySelector('summary').click();
    document.querySelector('#result').textContent=JSON.stringify({ commandOpen:command.open, filesOpen:files.open, status:command.dataset.status, name:command.querySelector('.activity-title').getAttribute('aria-label'), added:files.querySelectorAll('pre .diff-added').length, removed:files.querySelectorAll('pre .diff-removed').length, details:!!command.querySelector('.tool-details-label'), visible:command.getBoundingClientRect().width<=innerWidth, clamp:getComputedStyle(long.querySelector('.activity-title')).webkitLineClamp, previewClamp, commandPreviewScroll, commandWhiteSpace, scrollbarWidth, scrollbarColor, globalScrollbarWidth, globalThemeColor, diffScroll, diffWhiteSpace, full:long.querySelector('pre').textContent.includes(longText), closed:!long.open });
  </script>`;
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-tool-dom-'));
  try {
    const page = path.join(temp, 'fixture.html'); fs.writeFileSync(page, html);
    for (const width of [390, 1280]) {
      const out = execFileSync(chrome, ['--headless','--no-sandbox','--disable-gpu',`--user-data-dir=${temp}/profile-${width}`,`--window-size=${width},844`,'--dump-dom',pathToFileURL(page).href], { encoding:'utf8', timeout:20000, stdio:['ignore','pipe','pipe'] });
      const value = JSON.parse(out.match(/<output id="result">([^<]+)<\/output>/)[1]);
      assert.deepEqual(value, {commandOpen:true,filesOpen:true,status:'success',name:'Ran echo ok. Completado',added:1,removed:1,details:true,visible:true,clamp:'2',previewClamp:'2',commandPreviewScroll:true,commandWhiteSpace:'pre',scrollbarWidth:'thin',scrollbarColor:'rgb(170, 187, 204) rgb(17, 34, 51)',globalScrollbarWidth:'thin',globalThemeColor:'rgb(51, 68, 85) rgb(17, 34, 51)',diffScroll:true,diffWhiteSpace:'pre',full:true,closed:true});
    }
  } finally { fs.rmSync(temp, {recursive:true,force:true}); }
});
