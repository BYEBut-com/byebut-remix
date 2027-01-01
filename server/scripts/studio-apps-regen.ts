/**
 * Regenera las 3 apps full-stack con el GeneratorEngine actualizado
 * y verifica los fixes: rutas backend, SQL INSERT, páginas con datos reales.
 */
import { interpretPrompt } from '../services/promptInterpreter.js';
import { GeneratorEngine } from '../services/generatorEngine.js';
import { writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'fs';
import { join } from 'path';

const OUTPUT_DIR = join(process.cwd(), '..', 'generated-output');

const APPS = [
  {
    name: 'family-dashboard',
    prompt:
      'Dashboard familiar que unifique screen time, XP, ByeTokens y huella de carbono. Auth para padres, gráficos de tendencia, exportar reportes PDF, búsqueda de actividad histórica.',
  },
  {
    name: 'school-management',
    prompt:
      'Sistema de gestión escolar con registro de estudiantes, calificaciones, asistencia, comunicación con padres, reportes automáticos y portal de tareas.',
  },
  {
    name: 'healthcare-portal',
    prompt:
      'Portal de salud con reservas de turnos médicos, historial de pacientes, prescripciones digitales, telemedicina y recordatorios de medicación.',
  },
];

interface AppCheck {
  name: string;
  files: number;
  entities: string[];
  pages: { route: string; hasEntityBrowser: boolean }[];
  backendImportOk: boolean;
  insertHasOwnerId: boolean;
  apiUrlOk: boolean;
  rootLayoutHasHtml: boolean;
}

async function main() {
  const checks: AppCheck[] = [];

  for (const app of APPS) {
    console.log(`\n=== ${app.name} ===`);
    const interpretation = await interpretPrompt(app.prompt, { region: 'latam', style: 'premium' });
    const bp = interpretation.blueprint;
    console.log(
      `Blueprint: ${bp.name} | entities=[${bp.entities.map((e) => e.name)}] pages=[${bp.pages.map((p) => p.route)}]`
    );

    const files = await GeneratorEngine.generateFromBlueprint(bp);
    const appDir = join(OUTPUT_DIR, 'apps', app.name);
    mkdirSync(appDir, { recursive: true });
    // Limpia archivos generados viejos pero preserva node_modules (reinstall caro)
    for (const entry of readdirSync(appDir)) {
      if (entry === 'node_modules' || entry === 'backend') continue;
      rmSync(join(appDir, entry), { recursive: true, force: true });
    }
    const backendDir = join(appDir, 'backend');
    if (existsSync(backendDir)) {
      for (const entry of readdirSync(backendDir)) {
        if (entry === 'node_modules') continue;
        rmSync(join(backendDir, entry), { recursive: true, force: true });
      }
    }
    files.forEach((content, p) => {
      const fp = join(appDir, p);
      mkdirSync(join(fp, '..'), { recursive: true });
      writeFileSync(fp, content);
    });
    console.log(`✅ ${files.size} archivos en ${appDir}`);

    // ---- Verificaciones ----
    const indexTs = files.get('backend/src/index.ts') ?? '';
    const backendImportOk = !indexTs.includes('routes/backend/src');
    const crudFiles = [...files.keys()].filter(
      (k) => k.startsWith('backend/src/routes/') && k !== 'backend/src/routes/health.ts'
    );
    let insertHasOwnerId = true;
    for (const cf of crudFiles) {
      const c = files.get(cf) ?? '';
      if (c.includes('INSERT INTO') && !/VALUES \(\$1/.test(c)) insertHasOwnerId = false;
    }
    const envExample = files.get('.env.example') ?? '';
    const apiUrlOk =
      envExample.includes('localhost:3002') && !envExample.includes('localhost:3102');
    const rootLayout = files.get('app/layout.tsx') ?? '';
    const rootLayoutHasHtml = rootLayout.includes('<html');

    const pages = bp.pages.map((p) => {
      const content = files.get(p.route === '/' ? 'app/page.tsx' : `app${p.route}/page.tsx`) ?? '';
      return {
        route: p.route,
        hasEntityBrowser:
          content.includes('useState') ||
          content.includes('rows.map') ||
          content.includes('Loading'),
      };
    });

    checks.push({
      name: app.name,
      files: files.size,
      entities: bp.entities.map((e) => e.name),
      pages,
      backendImportOk,
      insertHasOwnerId,
      apiUrlOk,
      rootLayoutHasHtml,
    });
    console.log(
      `   checks: importOk=${backendImportOk} insertOk=${insertHasOwnerId} apiUrl=${apiUrlOk} rootLayout=${rootLayoutHasHtml}`
    );
  }

  console.log('\n=== RESUMEN ===');
  for (const c of checks) {
    const ok =
      c.backendImportOk &&
      c.insertHasOwnerId &&
      c.apiUrlOk &&
      c.rootLayoutHasHtml &&
      c.pages.every((p) => p.hasEntityBrowser);
    console.log(
      `${ok ? '✅' : '❌'} ${c.name}: ${c.files} files, entities=[${c.entities}], pages=${c.pages.map((p) => `${p.route}${p.hasEntityBrowser ? '+' : '-'}`).join(',')}`
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
