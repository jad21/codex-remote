const test = require('node:test');
const assert = require('node:assert/strict');
const { skillsForCwd, filterSkills, insertSkillMarker } = require('../../src/codex-web/skills/catalog.cjs');

// Una ruta debe corresponder al cwd pedido y no debe sugerir skills deshabilitadas.
test('normaliza skills habilitadas para el cwd exacto', () => {
  const result = {data:[
    {cwd:'/a',skills:[{name:'goal',description:'Plan',enabled:true,path:'/a/goal.md'},{name:'off',enabled:false}]},
    {cwd:'/b',skills:[{name:'other',enabled:true}]},
  ]};
  assert.deepEqual(skillsForCwd(result, '/a'), [{name:'goal',description:'Plan',displayName:'',enabled:true,path:'/a/goal.md'}]);
  assert.deepEqual(skillsForCwd(result, '/missing'), []);
});

// El filtro busca en nombre y descripción, sin depender de mayúsculas.
test('filtra catálogo por nombre o descripción', () => {
  const skills = [{name:'goal',description:'Plan operativo'},{name:'mcp',description:'Conectores'}];
  assert.deepEqual(filterSkills(skills, 'OPER'), [skills[0]]);
});

// Insertar una skill conserva ambos lados del borrador y el cursor nuevo.
test('inserta marcador de skill donde está el cursor', () => {
  assert.deepEqual(insertSkillMarker('antesdespués', 5, 5, 'goal'), {
    value:'antes $goal después', start:12, end:12,
  });
});

// El marcador conserva namespace válido de skills del sistema como audiogen:generate-audio.
test('inserta skills con namespace', () => {
  assert.deepEqual(insertSkillMarker('texto', 5, 5, 'audiogen:generate-audio'), {
    value:'texto $audiogen:generate-audio ', start:31, end:31,
  });
});

// Objetivo: permitir encontrar una skill por el nombre mostrado, no solo por su identificador interno.
// Flujo: nombre visible → búsqueda sin mayúsculas → resultado correspondiente.
test('filters skills by their displayed name', () => {
  const skills = [{name:'arch-go',displayName:'Arquitectura Go',description:'Diseño de paquetes'}];
  assert.deepEqual(filterSkills(skills, 'arquitectura'), skills);
});
