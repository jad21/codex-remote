const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

// Objetivo: los scripts clásicos comparten ámbito y deben poder inicializar sonido y temas juntos.
// Flujo: sonido cargado → cargar temas en el mismo ámbito → ambos contratos disponibles.
test('sound and theme browser scripts initialize together without global declaration collisions', () => {
  const context = vm.createContext({ console, document: { addEventListener() {} } });
  const root = path.resolve(__dirname, '../../src/codex-web');
  for (const file of ['sound/notifications.cjs', 'themes/model.cjs']) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    new vm.Script(source, { filename: file }).runInContext(context);
  }
  assert.ok(context.CodexThemeDomain);
});

// Objetivo: abrir o redimensionar el menú conserva el icono, el indicador y su descripción de estado.
// Flujo: botón con estado → sincronizar barra móvil → icono y accesibilidad intactos.
test('sidebar visibility keeps the chat icon and status label', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../src/codex-web/generated/app.js'), 'utf8');
  const body = source.match(/function syncSidebarVisibility\(\) \{[\s\S]*?\n\}\n\nfunction setSidebarOpen/)?.[0];
  assert.ok(body);
  const element = () => ({ classList: { toggle() {} }, setAttribute(name, value) { this[name] = value; }, removeAttribute() {} });
  const menu = element();
  menu['aria-label'] = 'Chats bloqueados';
  Object.defineProperty(menu, 'textContent', { set() { throw new Error('chat icon was replaced'); } });
  const searchMenu = element();
  Object.defineProperty(searchMenu, 'textContent', { set() { throw new Error('search icon was replaced'); } });
  const ui = Object.fromEntries(['sidebar', 'shell', 'sidebarScrim', 'sidebarSwipeEdge', 'chat', 'sidebarContent', 'sidebarResizer', 'sidebarToggle'].map((name) => [name, element()]));
  Object.assign(ui, { menu, searchMenu });
  const context = vm.createContext({ ui, state: { sidebarOpen: false, sidebarCollapsed: false }, sidebarIsMobile: () => true });
  new vm.Script(body.replace(/\n\nfunction setSidebarOpen$/, '') + '\nsyncSidebarVisibility();').runInContext(context);
  assert.equal(menu['aria-label'], 'Chats bloqueados');
});
