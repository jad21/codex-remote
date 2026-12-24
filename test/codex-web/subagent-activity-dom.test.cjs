const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

// Objetivo: ejercitar en Chromium el DOM real usado por actividad compacta, clic y navegación confirmada.
// ```mermaid
// flowchart LR
//   P[relación confirmada] --> B[botón hermano de summary]
//   B -->|clic| R[child read-only]
//   R --> D[borrador y adjuntos del padre intactos]
//   U[relación no confirmada] --> T[texto, sin control]
// ```
test('confirmed agent action works in real narrow and desktop DOM layouts without nested controls', () => {
  const chrome = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']
    .find((candidate) => fs.existsSync(candidate));
  assert.ok(chrome, 'Chromium is required for the real-DOM integration fixture');
  const component = fs.readFileSync(require.resolve('../../src/codex-web/threads/activity-dom.cjs'), 'utf8');
  const activityDomain = fs.readFileSync(require.resolve('../../src/codex-web/threads/activity.cjs'), 'utf8');
  const navigationDomain = fs.readFileSync(require.resolve('../../src/codex-web/threads/navigation.cjs'), 'utf8');
  const stylesheet = pathToFileURL(path.resolve(__dirname, '../../src/codex-web/workspaces.css')).href;
  const fixture = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="${stylesheet}"><body><output id="result"></output><script>${activityDomain}\n${navigationDomain}\n${component}
    const activity = document.createElement('details');
    activity.open = true;
    activity.innerHTML = '<summary><span class="activity-title"></span></summary><pre></pre>';
    document.body.append(activity);
    const parent = { draft: 'keep this draft', attachments: ['file-1'] };
    const navigation = CodexThreadNavigation.createSubagentNavigation();
    navigation.select('parent', { id: 'parent' });
    const candidates = [{ id: 'parent' }, { id: 'child-1', parentThreadId: 'parent' }, { id: 'unrelated', parentThreadId: 'other' }];
    const confirmed = CodexThreadActivity.confirmedSubagentTarget('child-1', 'parent', candidates);
    const unconfirmed = CodexThreadActivity.confirmedSubagentTarget('unrelated', 'parent', candidates);
    let opened = 0;
    CodexThreadActivityDOM.appendConfirmedTargets({
      activity, action: 'Enviando mensaje', document,
      targets: [{ id: confirmed?.id || '', name: 'Exploradora' }, { id: unconfirmed?.id || '', name: 'Sin relación confirmada' }],
      onOpen(id) { opened++; navigation.openChild('parent', confirmed); navigation.select(id); },
    });
    const link = activity.querySelector('.collab-agent-link');
    const nestedControls = activity.querySelectorAll('summary button, summary a').length;
    link.focus();
    link.click();
    document.querySelector('#result').textContent = JSON.stringify({
      opened, selected: navigation.select('child-1').threadId, readOnly: navigation.select('child-1').readOnly,
      draft: parent.draft, attachments: parent.attachments,
      nestedControls, focusable: document.activeElement === link,
      mobileViewport: window.matchMedia('(max-width: 600px)').matches,
      visibleInViewport: link.getBoundingClientRect().width > 0
        && link.getBoundingClientRect().right <= window.innerWidth,
      unconfirmedIsText: activity.textContent.includes('Sin relación confirmada')
        && ![...activity.querySelectorAll('button')].some((button) => button.textContent.includes('Sin relación confirmada')),
    });
  </script></body>`;
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-web-dom-'));
  try {
    const page = path.join(directory, 'fixture.html');
    fs.writeFileSync(page, fixture);
    for (const viewportWidth of [390, 1280]) {
      let html;
      try {
        html = execFileSync(chrome, ['--headless', '--no-sandbox', '--disable-gpu',
          `--user-data-dir=${path.join(directory, `profile-${viewportWidth}`)}`,
          `--window-size=${viewportWidth},844`, '--dump-dom', `file://${page}`], {
          encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'],
        });
      } catch (error) {
        assert.fail(`Chromium could not execute the DOM fixture: ${error.stderr || error.message}`);
      }
      const result = html.match(/<output id="result">([^<]+)<\/output>/)?.[1];
      assert.ok(result, 'Chromium fixture did not produce its DOM result');
      assert.deepEqual(JSON.parse(result), {
        opened: 1, selected: 'child-1', readOnly: true, draft: 'keep this draft', attachments: ['file-1'],
        nestedControls: 0, focusable: true, unconfirmedIsText: true,
        mobileViewport: viewportWidth <= 600, visibleInViewport: true,
      });
    }
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
