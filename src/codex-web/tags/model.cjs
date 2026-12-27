// Objetivo: mantener filtros, búsqueda y recientes de tags locales al navegador.
const TAG_FILTER_KEY = 'codex-web-tag-filter-v1';
const TAG_RECENTS_KEY = 'codex-web-tag-recents-v1';

function safeRead(storage, key, fallback) {
  try { const value = storage?.getItem(key); return value === null || value === undefined ? fallback : JSON.parse(value); }
  catch { return fallback; }
}

function createTagPreferences(storage = null) {
  let filter = { tagIds: [], untagged: false };
  let recent = [];
  function reload() {
    const savedFilter = safeRead(storage, TAG_FILTER_KEY, filter);
    if (savedFilter && Array.isArray(savedFilter.tagIds) && savedFilter.tagIds.every((id) => typeof id === 'string') && typeof savedFilter.untagged === 'boolean') {
      filter = { tagIds: [...new Set(savedFilter.tagIds)], untagged: savedFilter.untagged };
    }
    const savedRecent = safeRead(storage, TAG_RECENTS_KEY, recent);
    if (Array.isArray(savedRecent) && savedRecent.every((id) => typeof id === 'string')) recent = [...new Set(savedRecent)].slice(0, 8);
  }
  function save(key, value) { try { storage?.setItem(key, JSON.stringify(value)); } catch {} }
  reload();
  return {
    reload,
    filter: () => ({ tagIds: [...filter.tagIds], untagged: filter.untagged }),
    setFilter(value) {
      filter = { tagIds: [...new Set((value?.tagIds || []).filter((id) => typeof id === 'string'))], untagged: value?.untagged === true };
      save(TAG_FILTER_KEY, filter); return this.filter();
    },
    recent: () => [...recent],
    touch(id) { if (typeof id !== 'string' || !id) return; recent = [id, ...recent.filter((item) => item !== id)].slice(0, 8); save(TAG_RECENTS_KEY, recent); },
    clearMissing(ids) { recent = recent.filter((id) => ids.has(id)); filter.tagIds = filter.tagIds.filter((id) => ids.has(id)); save(TAG_RECENTS_KEY, recent); save(TAG_FILTER_KEY, filter); },
  };
}

function orderTags(tags, recent = []) {
  const rank = new Map(recent.map((id, index) => [id, index]));
  return [...(tags || [])].sort((left, right) => (rank.has(left.id) ? rank.get(left.id) : Infinity) - (rank.has(right.id) ? rank.get(right.id) : Infinity)
    || left.name.localeCompare(right.name, undefined, { sensitivity: 'base' }));
}

function matchesTagFilter(threadId, snapshot, filter) {
  if (!filter?.tagIds?.length && !filter?.untagged) return true;
  const assigned = snapshot?.assignments?.[threadId] || [];
  return filter.untagged && assigned.length === 0 || filter.tagIds?.some((id) => assigned.includes(id)) === true;
}

function searchTags(tags, query) {
  const needle = String(query || '').trim().toLocaleLowerCase();
  return !needle ? [...(tags || [])] : (tags || []).filter((tag) => tag.name.toLocaleLowerCase().includes(needle));
}

// Objetivo: combinar la visibilidad base de la conversación con el filtro local de tags.
function applyTagVisibility(row, { baseHidden = false, filtered = false } = {}) {
  const hidden = Boolean(baseHidden || filtered);
  row.hidden = hidden;
  row.classList?.toggle('tag-filter-hidden', Boolean(filtered && !baseHidden));
  return hidden;
}

function colorContrast(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return { text: '#111111', ratio: 0, warning: true };
  const channels = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255).map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  const black = (luminance + 0.05) / 0.05;
  const white = 1.05 / (luminance + 0.05);
  const ratio = Math.max(black, white);
  return { text: black >= white ? '#111111' : '#ffffff', ratio, warning: ratio < 7 };
}

const tagsModel = { createTagPreferences, orderTags, matchesTagFilter, searchTags, applyTagVisibility, colorContrast };
if (typeof module !== 'undefined') module.exports = tagsModel;
