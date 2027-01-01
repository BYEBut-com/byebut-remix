import { interpretPrompt } from '../services/promptInterpreter.js';

const prompts = [
  'Dashboard familiar que unifique screen time, XP, ByeTokens y huella de carbono',
  'Sistema de gestión escolar con registro de estudiantes, calificaciones, asistencia',
  'Portal de salud con reservas de turnos médicos, historial de pacientes',
  'Marketplace de trueque de libros usados entre vecinos',
];

async function main() {
  for (const p of prompts) {
    const r = await interpretPrompt(p, { region: 'latam', style: 'premium' });
    const bp = r.blueprint;
    console.log(`\nPROMPT: ${p.slice(0, 60)}`);
    console.log(`  name=${bp.name} domain=${bp.domain} src=${r.source}`);
    console.log(`  entities=[${bp.entities.map((e) => e.name).join(',')}]`);
    console.log(`  pages=[${bp.pages.map((pg) => pg.route).join(',')}]`);
    console.log(`  caps=[${bp.capabilities.map((c) => c.id).join(',')}]`);
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
