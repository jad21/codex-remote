// Objetivo: enviar un toque solo después de que el teclado confirme el texto completo.
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');

test('el envío táctil espera compositionend e input final sin perder escritura posterior', async t => {
  const executablePath = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(fs.existsSync);
  const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
  await page.setContent('<form id="fixture-composer"><textarea id="prompt"></textarea><div class="composer-tools"><button id="send" type="submit">Enviar</button><button id="enqueue-message" type="submit">Encolar</button></div></form>');
  await page.addScriptTag({ path: require.resolve('../../src/codex-web/composer/widget.js') });
  await page.evaluate(() => {
    window.sent = []; window.reports = []; window.composerKey = 'a';
    mountComposerImeSubmit({ composer: document.querySelector('#fixture-composer'), prompt: document.querySelector('#prompt'), getComposerKey: () => window.composerKey, report: text => window.reports.push(text) });
    document.querySelector('#fixture-composer').addEventListener('submit', event => {
      event.preventDefault(); window.sent.push({ text: document.querySelector('#prompt').value, button: event.submitter?.id }); document.querySelector('#prompt').value = '';
    });
  });
  await page.evaluate(() => {
    const p = document.querySelector('#prompt'); p.value = 'primera\núlti';
    p.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    document.querySelector('#send').click();
    document.querySelector('#send').click();
  });
  assert.deepEqual(await page.evaluate(() => window.sent), []);
  await page.evaluate(() => {
    const p = document.querySelector('#prompt');
    p.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    p.value = 'primera\núltima línea'; p.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertCompositionText' }));
  });
  await page.waitForFunction(() => window.sent.length === 1);
  assert.deepEqual(await page.evaluate(() => window.sent), [{ text: 'primera\núltima línea', button: 'send' }]);
  assert.equal(await page.locator('#prompt').inputValue(), '');
  await page.locator('#prompt').fill('mensaje nuevo');
  await page.waitForTimeout(150);
  assert.equal(await page.locator('#prompt').inputValue(), 'mensaje nuevo');

  // Criterio: al cambiar de conversación una intención pendiente no debe enviarse al hilo nuevo.
  await page.evaluate(() => {
    const p = document.querySelector('#prompt'); p.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    document.querySelector('#send').click(); window.composerKey = 'b'; document.dispatchEvent(new Event('conversation-selection-changed'));
    p.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
  });
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => window.sent.length), 1);
  assert.equal(await page.locator('#prompt').inputValue(), 'mensaje nuevo');

  // Criterio: si compositionend ocurre antes del toque, también se espera el input final.
  await page.evaluate(() => {
    const p = document.querySelector('#prompt');
    p.value = 'texto incompleto'; p.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    p.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
    document.querySelector('#enqueue-message').click();
    p.value = 'texto completo'; p.dispatchEvent(new InputEvent('input', { bubbles: true }));
  });
  await page.waitForFunction(() => window.sent.length === 2);
  assert.deepEqual(await page.evaluate(() => window.sent[1]), { text: 'texto completo', button: 'enqueue-message' });

  // Criterio: un input tardío también se incluye si el teclado no emite eventos de composición.
  await page.evaluate(() => {
    const p = document.querySelector('#prompt'); p.value = 'última';
    document.querySelector('#send').click();
    setTimeout(() => { p.value = 'última línea confirmada'; p.dispatchEvent(new InputEvent('input', { bubbles: true })); }, 25);
  });
  await page.waitForFunction(() => window.sent.length === 3);
  assert.deepEqual(await page.evaluate(() => window.sent[2]), { text: 'última línea confirmada', button: 'send' });

  // Criterio: si el teclado nunca confirma, se conserva el borrador y se informa sin enviar.
  await page.evaluate(() => {
    const p = document.querySelector('#prompt'); p.value = 'no perder';
    p.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    document.querySelector('#send').click();
  });
  await page.waitForFunction(() => window.reports.length === 1, null, { timeout: 4000 });
  assert.match(await page.evaluate(() => window.reports[0]), /borrador se conserva/);
  assert.equal(await page.locator('#prompt').inputValue(), 'no perder');
  assert.equal(await page.evaluate(() => window.sent.length), 3);
  await page.evaluate(() => document.querySelector('#prompt').dispatchEvent(new CompositionEvent('compositionend', { bubbles: true })));
  await page.waitForTimeout(120);
  await page.evaluate(() => document.querySelector('#fixture-composer').requestSubmit());
  assert.deepEqual(await page.evaluate(() => window.sent[3]), { text: 'no perder', button: undefined });
});
