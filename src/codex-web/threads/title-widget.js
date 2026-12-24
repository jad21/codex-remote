// Sincroniza el título visible de la selección con notificaciones válidas del servidor.
const threadTitleWidget = (() => {
  let selectedThreadId = null;
  const title = document.getElementById('thread-title');
  let selectedTitle = threadTitleDomain.threadTitlePresentation(null).full;
  const presentation = () => threadTitleDomain.threadTitlePresentation(selectedThreadId ? selectedTitle : null);
  function syncDocumentTitle() {
    const current = presentation();
    if (title.textContent !== current.full) title.textContent = current.full;
    document.title = current.full;
    title.title = current.full;
    title.setAttribute('aria-label', current.full);
  }
  const observer = new MutationObserver(syncDocumentTitle);
  observer.observe(title, { childList: true, characterData: true, subtree: true });
  title.addEventListener('click', () => {
    const expanded = title.getAttribute('aria-expanded') !== 'true';
    title.setAttribute('aria-expanded', String(expanded));
    title.classList.toggle('thread-title-expanded', expanded);
    syncDocumentTitle();
  });
  title.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && title.getAttribute('aria-expanded') === 'true') {
      title.setAttribute('aria-expanded', 'false');
      title.classList.remove('thread-title-expanded');
      title.focus();
    }
  });
  syncDocumentTitle();
  return {
    select(threadId, name = null) {
      selectedThreadId = typeof threadId === 'string' ? threadId : null;
      selectedTitle = threadTitleDomain.threadTitlePresentation(name).full;
      title.textContent = selectedTitle;
      title.setAttribute('aria-expanded', 'false');
      title.classList.remove('thread-title-expanded');
      syncDocumentTitle();
    },
    resolve(threadId, name) {
      const resolvedTitle = threadTitleDomain.resolveSelectedThreadTitle(threadId, name, selectedThreadId);
      if (resolvedTitle === null) return false;
      selectedTitle = resolvedTitle;
      title.textContent = resolvedTitle;
      syncDocumentTitle();
      return true;
    },
    handleNotification(method, params) {
      const update = threadTitleDomain.normalizeThreadNameUpdate(method, params);
      if (!update) return false;
      const updatedTitle = threadTitleDomain.selectedThreadTitle(update, selectedThreadId);
      if (updatedTitle !== null) {
        selectedTitle = updatedTitle;
        title.textContent = updatedTitle;
        syncDocumentTitle();
      }
      threadSubagentsWidget.updateName(update.threadId, update.name);
      agentStatusToasts.rename(update.threadId, update.name);
      return true;
    },
  };
})();
