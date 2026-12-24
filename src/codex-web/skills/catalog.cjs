// Normaliza el contrato skills/list antes de exponer opciones al escritor.
function skillsForCwd(result, cwd) {
  if (!Array.isArray(result?.data) || typeof cwd !== 'string') return [];
  const scope = result.data.find((entry) => entry?.cwd === cwd);
  if (!Array.isArray(scope?.skills)) return [];
  return scope.skills.filter((skill) => skill?.enabled === true && typeof skill.name === 'string' && skill.name.trim())
    .map((skill) => ({
      name: skill.name.trim(),
      description: typeof skill.description === 'string' ? skill.description : '',
      displayName: typeof skill.interface?.displayName === 'string' ? skill.interface.displayName : '',
      enabled: true,
      path: typeof skill.path === 'string' ? skill.path : '',
    }));
}

// Filtra los campos visibles sin cambiar el orden del servidor.
function filterSkills(skills, query) {
  const needle = typeof query === 'string' ? query.trim().toLocaleLowerCase() : '';
  if (!needle) return [...skills];
  return skills.filter((skill) => `${skill.name} ${skill.displayName || ''} ${skill.description}`.toLocaleLowerCase().includes(needle));
}

// Construye inserción segura y una nueva posición para restaurar el cursor.
function insertSkillMarker(value, start, end, name) {
  const text = typeof value === 'string' ? value : '';
  const from = Math.max(0, Math.min(text.length, Number.isInteger(start) ? start : text.length));
  const to = Math.max(from, Math.min(text.length, Number.isInteger(end) ? end : from));
  if (typeof name !== 'string' || !/^[\w.:-]+$/.test(name)) throw new TypeError('Nombre de skill inválido');
  const prefix = text.slice(0, from);
  const suffix = text.slice(to);
  const separator = prefix && !/\s$/.test(prefix) ? ' ' : '';
  const marker = `$${name} `;
  const inserted = `${separator}${marker}`;
  const valueNext = `${prefix}${inserted}${suffix}`;
  const cursor = prefix.length + inserted.length;
  return { value: valueNext, start: cursor, end: cursor };
}

const skillCatalog = { skillsForCwd, filterSkills, insertSkillMarker };
if (typeof module !== 'undefined') module.exports = skillCatalog;
