/**
 * Main CLI entry point — ByeBut Technical & Financial Valuation System
 *
 * Subcommands:
 *   analyze    Scan + analyze workspace only (no valuation calculations)
 *   valorate   Full pipeline: scan → analyze → calculate → value → report
 *   export     Generate reports from an existing analysis JSON (stdin or file)
 *
 * Pipe support:
 *   - Output JSON to stdout with --json flag
 *   - Read analysis JSON from stdin when using `export` subcommand
 *   - Example: byebut analyze --json | byebut export --json
 *
 * Interactive mode:
 *   - Add --interactive (or -i) to be prompted for any missing required args
 *
 * Shell completion:
 *   - byebut completion bash   → print bash completion script
 *   - byebut completion zsh    → print zsh completion script
 *
 * Examples:
 *   node dist/main.js valorate --workspace /path/to/byebut
 *   node dist/main.js analyze  --workspace . --json > analysis.json
 *   node dist/main.js export   --from analysis.json --out reports/
 *   node dist/main.js valorate --interactive
 *   node dist/main.js completion bash >> ~/.bashrc
 *
 * @module main
 */

import * as path from 'path';
import * as fs from 'fs';
import * as readline from 'readline';
import * as crypto from 'crypto';
import { ejecutarValoración } from './orchestrator';
import { exportarReportes } from './utils/reportExporter';
import { obtenerConfigPredeterminada } from './config/schema';
import { cargarConfiguración } from './config/loader';
import { logger } from './utils/logger';

// ─── Types ────────────────────────────────────────────────────────────────────

type Subcommand = 'analyze' | 'valorate' | 'export' | 'completion' | 'help';

interface CliArgs {
  subcommand: Subcommand;
  workspace: string;
  config?: string;
  from?: string; // export: path to JSON analysis file (or '-' for stdin)
  out?: string; // export: output directory
  dryRun: boolean;
  verbose: boolean;
  json: boolean; // pipe-friendly JSON output on stdout
  interactive: boolean;
  completionShell?: 'bash' | 'zsh';
  help: boolean;
}

// ─── Arg parsing ─────────────────────────────────────────────────────────────

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    subcommand: 'valorate',
    workspace: process.cwd(),
    dryRun: false,
    verbose: false,
    json: false,
    interactive: false,
    help: false,
  };

  const rawArgs = argv.slice(2);
  if (rawArgs.length === 0) {
    args.help = true;
    return args;
  }

  // First positional arg may be a subcommand
  const first = rawArgs[0];
  if (first === 'analyze' || first === 'valorate' || first === 'export') {
    args.subcommand = first;
    rawArgs.shift();
  } else if (first === 'completion') {
    args.subcommand = 'completion';
    const shell = rawArgs[1];
    if (shell === 'bash' || shell === 'zsh') {
      args.completionShell = shell;
    } else {
      args.completionShell = undefined;
    }
    return args;
  } else if (first === 'help' || first === '--help' || first === '-h') {
    args.help = true;
    return args;
  }

  for (let i = 0; i < rawArgs.length; i++) {
    const arg = rawArgs[i];
    switch (arg) {
      case '--workspace':
      case '-w':
        args.workspace = path.resolve(rawArgs[++i] ?? '.');
        break;
      case '--config':
      case '-c':
        args.config = path.resolve(rawArgs[++i] ?? '');
        break;
      case '--from':
      case '-f':
        args.from = rawArgs[++i] ?? '-';
        break;
      case '--out':
      case '-o':
        args.out = rawArgs[++i] ?? '.';
        break;
      case '--dry-run':
        args.dryRun = true;
        break;
      case '--verbose':
      case '-v':
        args.verbose = true;
        break;
      case '--json':
      case '-j':
        args.json = true;
        break;
      case '--interactive':
      case '-i':
        args.interactive = true;
        break;
      case '--help':
      case '-h':
        args.help = true;
        break;
      default:
        if (arg.startsWith('-')) {
          logger.warn(`Argumento desconocido: ${arg}`);
        }
    }
  }

  return args;
}

// ─── Help ─────────────────────────────────────────────────────────────────────

function printHelp(subcommand?: Subcommand): void {
  if (subcommand === 'analyze') {
    console.log(`
Usage: byebut analyze [options]

Scan and analyze the workspace without running valuation.
Output includes SLOC counts, language distribution, and module inventory.

Options:
  -w, --workspace <path>  Path to analyze (default: cwd)
  -c, --config <yaml>     Config YAML (optional)
  -j, --json              Output JSON to stdout (pipe-friendly)
  -v, --verbose           Verbose logging
  -h, --help              Show this help

Examples:
  node dist/main.js analyze --workspace /path/to/byebut
  node dist/main.js analyze --workspace . --json > analysis.json
`);
    return;
  }

  if (subcommand === 'export') {
    console.log(`
Usage: byebut export [options]

Generate reports (Markdown + Excel) from an existing analysis JSON.
Reads from --from <file> or from stdin if --from is '-' or omitted with piped input.

Options:
  -f, --from <file>   Path to analysis JSON, or '-' for stdin (default: stdin)
  -o, --out <dir>     Output directory (default: ./reports)
  -j, --json          Output result JSON to stdout
  -v, --verbose       Verbose logging
  --dry-run           Skip writing files; just validate
  -h, --help          Show this help

Examples:
  node dist/main.js analyze --json | node dist/main.js export
  node dist/main.js export --from analysis.json --out reports/
`);
    return;
  }

  console.log(`
ByeBut Technical & Financial Valuation System
==============================================

Usage:
  node dist/main.js <subcommand> [options]

Subcommands:
  analyze            Scan + analyze workspace (no valuation)
  valorate           Full pipeline: scan → analyze → calculate → report  (default)
  export             Generate reports from existing analysis JSON
  completion <shell> Print shell completion script (bash|zsh)
  help               Show this help

Global options:
  -w, --workspace <path>  Workspace to analyze (default: cwd)
  -c, --config <yaml>     Valuation config YAML
  --dry-run               Skip writing output files
  -v, --verbose           Verbose logging
  -j, --json              Output JSON to stdout (pipe-friendly)
  -i, --interactive       Prompt for missing parameters
  -h, --help              Show this help

Examples:
  node dist/main.js valorate --workspace /path/to/byebut
  node dist/main.js valorate --workspace . --config config/valuation_config.yaml
  node dist/main.js analyze  --json > analysis.json
  node dist/main.js export   --from analysis.json --out reports/
  node dist/main.js analyze  --json | node dist/main.js export
  node dist/main.js valorate --interactive
  node dist/main.js completion bash >> ~/.bashrc
  node dist/main.js completion zsh  >> ~/.zshrc

Pipe examples:
  # Analyze and pipe straight into export
  byebut analyze --json | byebut export

  # Pretty-print JSON output
  byebut valorate --json | jq .valoración

  # Save analysis, then regenerate reports later
  byebut analyze --json > analysis.json
  byebut export  --from analysis.json
`);
}

// ─── Interactive prompt ───────────────────────────────────────────────────────

interface InteractiveInputs {
  workspace: string;
  config?: string;
}

async function promptInteractive(args: CliArgs): Promise<InteractiveInputs> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stderr, // keep stderr separate from JSON stdout
  });

  const ask = (question: string, defaultValue?: string): Promise<string> =>
    new Promise((resolve) => {
      const prompt = defaultValue ? `${question} [${defaultValue}]: ` : `${question}: `;
      rl.question(prompt, (answer) => {
        resolve(answer.trim() || defaultValue || '');
      });
    });

  process.stderr.write('\n╔══════════════════════════════════════════════╗\n');
  process.stderr.write('║  ByeBut Valuation — Modo Interactivo          ║\n');
  process.stderr.write('╚══════════════════════════════════════════════╝\n\n');

  const workspace = await ask('📁 Ruta del workspace a analizar', args.workspace || process.cwd());
  const configInput = await ask(
    '⚙  Ruta al archivo de config YAML (Enter para usar defaults)',
    args.config
  );

  rl.close();

  return {
    workspace: path.resolve(workspace),
    config: configInput ? path.resolve(configInput) : undefined,
  };
}

// ─── Stdin reader (for pipe support) ─────────────────────────────────────────

function readStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    process.stdin.on('data', (chunk) => chunks.push(chunk));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    process.stdin.on('error', reject);
  });
}

// ─── Subcommand: analyze ──────────────────────────────────────────────────────

async function runAnalyze(args: CliArgs): Promise<void> {
  if (!fs.existsSync(args.workspace)) {
    process.stderr.write(`Error: workspace no encontrado: "${args.workspace}"\n`);
    process.exitCode = 1;
    return;
  }

  const config =
    args.config && fs.existsSync(args.config)
      ? cargarConfiguración(args.config)
      : obtenerConfigPredeterminada();

  // Lightweight SLOC scan using the same logic as orchestrator
  const { slocTotal, slocPorLenguaje, módulos } = scanWorkspace(args.workspace);

  const result = {
    subcommand: 'analyze',
    workspace: args.workspace,
    timestamp: new Date().toISOString(),
    slocTotal,
    slocPorLenguaje,
    módulos,
    config,
  };

  if (args.json) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } else {
    logger.info('═══════════════════════════════════════════════');
    logger.info('  ByeBut — Análisis de Workspace');
    logger.info(`  Workspace: ${args.workspace}`);
    logger.info(`  SLOC Total: ${slocTotal.toLocaleString()}`);
    logger.info('  SLOC por lenguaje:');
    Object.entries(slocPorLenguaje)
      .filter(([, v]) => v > 0)
      .sort(([, a], [, b]) => b - a)
      .forEach(([lang, sloc]) => logger.info(`    ${lang}: ${sloc.toLocaleString()}`));
    logger.info(`  Módulos detectados: ${módulos.join(', ')}`);
    logger.info('═══════════════════════════════════════════════');
  }
}

/**
 * Calculate SHA-256 hash of config object (deterministic JSON stringify)
 */
function calcularHashDeConfig(config: any): string {
  const jsonString = JSON.stringify(config, Object.keys(config).sort());
  return crypto.createHash('sha256').update(jsonString).digest('hex');
}

/**
 * Track config changes by comparing with last known hash
 * Returns true if config changed (or no previous hash exists)
 */
function detectarCambioDeConfig(
  config: any,
  workspacePath: string
): { changed: boolean; previousHash?: string; currentHash: string } {
  const hashDir = path.join(workspacePath, 'config');
  const hashFile = path.join(hashDir, '.last_config_hash');
  const currentHash = calcularHashDeConfig(config);

  try {
    if (fs.existsSync(hashFile)) {
      const previousHash = fs.readFileSync(hashFile, 'utf-8').trim();
      const changed = previousHash !== currentHash;
      return { changed, previousHash, currentHash };
    }
    return { changed: true, currentHash };
  } catch (error) {
    logger.warn(`Error al leer hash anterior: ${error}`);
    return { changed: true, currentHash };
  }
}

/**
 * Update the last known config hash
 */
function actualizarHashDeConfig(config: any, workspacePath: string): void {
  const hashDir = path.join(workspacePath, 'config');
  const hashFile = path.join(hashDir, '.last_config_hash');
  const currentHash = calcularHashDeConfig(config);

  try {
    fs.mkdirSync(hashDir, { recursive: true });
    fs.writeFileSync(hashFile, currentHash);
    logger.debug(`Hash de config guardado: ${hashFile}`);
  } catch (error) {
    logger.warn(`Error al guardar hash de config: ${error}`);
  }
}

// ─── Subcommand: valorate ─────────────────────────────────────────────────────

async function runValorate(args: CliArgs): Promise<void> {
  // Load config first to track changes
  const config =
    args.config && fs.existsSync(args.config)
      ? cargarConfiguración(args.config)
      : obtenerConfigPredeterminada();

  // Detect config changes and log to audit trail
  const hashCheck = detectarCambioDeConfig(config, args.workspace);
  if (hashCheck.changed) {
    logger.info('Detectado cambio de configuración');
    if (hashCheck.previousHash) {
      logger.info(`Hash anterior: ${hashCheck.previousHash.substring(0, 8)}...`);
    }
    logger.info(`Hash actual:    ${hashCheck.currentHash.substring(0, 8)}...`);

    // For a more detailed audit trail, we would need to save the old config
    // For now, we just log the hash change
    if (hashCheck.previousHash) {
      logger.info(
        `Configuración cambiada (hash: ${hashCheck.previousHash.substring(0, 8)}... → ${hashCheck.currentHash.substring(0, 8)}...)`
      );
    } else {
      logger.info('Primera ejecución con esta configuración');
    }

    // Update the hash for next run
    actualizarHashDeConfig(config, args.workspace);
  }

  const resultado = await ejecutarValoración({
    rutaWorkspace: args.workspace,
    rutaConfig: args.config,
    verbosidad: args.verbose ? 'verbose' : 'normal',
    dryRun: args.dryRun,
  });

  if (!resultado.exitoso) {
    const fallidas = resultado.fases.filter((f) => !f.éxito);
    fallidas.forEach((f) => logger.error(`  ✗ ${f.fase}: ${f.error}`));
    process.exitCode = 1;
    if (args.json) {
      process.stdout.write(JSON.stringify({ exitoso: false, fases: fallidas }, null, 2) + '\n');
    }
    return;
  }

  if (resultado.advertencias.length > 0) {
    resultado.advertencias.forEach((a) => logger.warn(`  ⚠ ${a}`));
  }

  if (resultado.archivosGenerados.length > 0 && !args.json) {
    logger.info('Archivos generados:');
    resultado.archivosGenerados.forEach((f) => logger.info(`  📄 ${f}`));
  }

  if (args.json) {
    // Pipe-friendly output: emit structured JSON
    process.stdout.write(
      JSON.stringify(
        {
          subcommand: 'valorate',
          timestamp: new Date().toISOString(),
          workspace: args.workspace,
          ...resultado,
        },
        null,
        2
      ) + '\n'
    );
  }
}

// ─── Subcommand: export ───────────────────────────────────────────────────────

async function runExport(args: CliArgs): Promise<void> {
  let rawJson: string;

  const fromFile = args.from;
  const isStdin = !fromFile || fromFile === '-' || (!process.stdin.isTTY && !fromFile);

  if (isStdin) {
    // Read from pipe / stdin
    if (process.stdin.isTTY) {
      process.stderr.write('Error: --from requerido o proveer JSON por stdin.\n');
      process.stderr.write('Uso: byebut analyze --json | byebut export\n');
      process.exitCode = 1;
      return;
    }
    rawJson = await readStdin();
  } else if (fromFile && fs.existsSync(fromFile)) {
    rawJson = fs.readFileSync(fromFile, 'utf-8');
  } else {
    process.stderr.write(`Error: archivo no encontrado: "${fromFile}"\n`);
    process.exitCode = 1;
    return;
  }

  let analysisData: Record<string, unknown>;
  try {
    analysisData = JSON.parse(rawJson) as Record<string, unknown>;
  } catch {
    process.stderr.write('Error: JSON inválido en entrada.\n');
    process.exitCode = 1;
    return;
  }

  // Build ValuationData from the parsed JSON
  const config =
    (analysisData.config as ReturnType<typeof obtenerConfigPredeterminada>) ??
    obtenerConfigPredeterminada();

  // Support both 'analyze' output and 'valorate' output as input
  const valoración = (analysisData.valoración as { bajo: number; medio: number; alto: number }) ?? {
    bajo: 0,
    medio: 0,
    alto: 0,
  };

  const data = {
    rutaWorkspace: (analysisData.workspace as string) ?? process.cwd(),
    slocTotal: (analysisData.slocTotal as number) ?? 0,
    slocPorLenguaje: (analysisData.slocPorLenguaje as Record<string, number>) ?? {},
    costoBase: (analysisData.costoBase as number) ?? 0,
    rcn: (analysisData.rcn as number) ?? valoración.medio ?? 0,
    rcnld: (analysisData.rcnld as number) ?? 0,
    dcf: (analysisData.dcf as import('./types/valuation').FlujoDeCajaDescontado) ?? undefined,
    berkus: (analysisData.berkus as number) ?? undefined,
    scorecard: (analysisData.scorecard as number) ?? undefined,
    comparables: (analysisData.comparables as number) ?? undefined,
    estratégico: (analysisData.estratégico as number) ?? undefined,
    valoración,
    config,
    advertencias: (analysisData.advertencias as string[]) ?? [],
    generadoEn: new Date(),
  };

  const outDir = args.out ?? path.join(process.cwd(), 'reports');

  const result = await exportarReportes(data, {
    outDir,
    write: !args.dryRun,
  });

  if (args.json) {
    process.stdout.write(
      JSON.stringify(
        {
          subcommand: 'export',
          archivos: result.archivos,
          markdownLength: result.markdownContent.length,
        },
        null,
        2
      ) + '\n'
    );
  } else {
    if (result.archivos.length > 0) {
      logger.info('Archivos exportados:');
      result.archivos.forEach((f) => logger.info(`  📄 ${f}`));
    } else if (args.dryRun) {
      logger.info('dry-run: reportes NO escritos');
    }
  }
}

// ─── Subcommand: completion ───────────────────────────────────────────────────

function runCompletion(shell: 'bash' | 'zsh' | undefined): void {
  if (!shell) {
    process.stderr.write('Uso: byebut completion <bash|zsh>\n');
    process.exitCode = 1;
    return;
  }

  // Read the pre-generated completion script from scripts/
  const scriptDir = path.join(__dirname, '..', 'scripts');
  const scriptPath = path.join(scriptDir, `completion.${shell}`);

  if (fs.existsSync(scriptPath)) {
    process.stdout.write(fs.readFileSync(scriptPath, 'utf-8'));
  } else {
    // Inline fallback if scripts/ folder isn't built yet
    if (shell === 'bash') {
      process.stdout.write(getBashCompletion());
    } else {
      process.stdout.write(getZshCompletion());
    }
  }
}

// ─── Workspace scanner (shared by analyze + orchestrator) ────────────────────

const EXTENSIONES: Record<string, string> = {
  '.ts': 'TypeScript',
  '.tsx': 'TypeScript',
  '.js': 'JavaScript',
  '.jsx': 'JavaScript',
  '.py': 'Python',
  '.rs': 'Rust',
  '.sql': 'SQL',
  '.go': 'Go',
  '.yaml': 'YAML',
  '.yml': 'YAML',
  '.md': 'Markdown',
  '.json': 'JSON',
};

const MÓDULO_RAÍCES: Record<string, string> = {
  'landing-next': 'Landing (Next.js)',
  server: 'Backend (Express)',
  'device-agent': 'Device Agent (Python)',
  'rust-sidecar': 'Rust Sidecar',
  supabase: 'Supabase / Migrations',
  '.kiro': 'Kiro Specs',
  src: 'Valuation System (src)',
};

function scanWorkspace(rutaWorkspace: string): {
  slocTotal: number;
  slocPorLenguaje: Record<string, number>;
  módulos: string[];
} {
  const slocPorLenguaje: Record<string, number> = {};
  const módulosDetectados = new Set<string>();

  const EXCLUSIONES = new Set([
    'node_modules',
    'dist',
    'build',
    '.next',
    'target',
    '.git',
    '__pycache__',
    '.venv',
  ]);

  function walk(dir: string, depth: number): void {
    if (depth > 8) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.name.startsWith('.') && entry.name !== '.kiro') continue;
      if (EXCLUSIONES.has(entry.name)) continue;

      const full = path.join(dir, entry.name);
      const rel = path.relative(rutaWorkspace, full);
      const topLevel = rel.split(path.sep)[0] ?? '';

      if (entry.isDirectory()) {
        if (MÓDULO_RAÍCES[topLevel]) módulosDetectados.add(MÓDULO_RAÍCES[topLevel]);
        walk(full, depth + 1);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        const lang = EXTENSIONES[ext];
        if (!lang) continue;

        try {
          const content = fs.readFileSync(full, 'utf-8');
          const nonEmpty = content
            .split('\n')
            .filter(
              (l) =>
                l.trim().length > 0 &&
                !l.trim().startsWith('//') &&
                !l.trim().startsWith('#') &&
                !l.trim().startsWith('*') &&
                !l.trim().startsWith('/*')
            ).length;
          slocPorLenguaje[lang] = (slocPorLenguaje[lang] ?? 0) + nonEmpty;
        } catch {
          // skip unreadable
        }
      }
    }
  }

  walk(rutaWorkspace, 0);

  const slocTotal = Object.values(slocPorLenguaje).reduce((a, b) => a + b, 0);
  return { slocTotal, slocPorLenguaje, módulos: [...módulosDetectados] };
}

// ─── Shell completion scripts (inline) ───────────────────────────────────────

function getBashCompletion(): string {
  return `# ByeBut Valuation System — Bash completion
# Add to ~/.bashrc:
#   eval "$(node dist/main.js completion bash)"
# Or source directly:
#   source <(node dist/main.js completion bash)

_byebut_complete() {
  local cur prev words cword
  _init_completion || return

  local subcommands="analyze valorate export completion help"
  local global_opts="--workspace --config --dry-run --verbose --json --interactive --help"
  local analyze_opts="--workspace --config --json --verbose --help"
  local valorate_opts="--workspace --config --dry-run --verbose --json --interactive --help"
  local export_opts="--from --out --dry-run --verbose --json --help"
  local completion_shells="bash zsh"

  if [[ \${cword} -eq 1 ]]; then
    COMPREPLY=( \$(compgen -W "\${subcommands}" -- "\${cur}") )
    return 0
  fi

  local subcommand="\${words[1]}"
  case "\${subcommand}" in
    analyze)
      case "\${prev}" in
        --workspace|-w) _filedir -d ;;
        --config|-c)    _filedir '*.yaml' ;;
        *)              COMPREPLY=( \$(compgen -W "\${analyze_opts}" -- "\${cur}") ) ;;
      esac
      ;;
    valorate)
      case "\${prev}" in
        --workspace|-w) _filedir -d ;;
        --config|-c)    _filedir '*.yaml' ;;
        *)              COMPREPLY=( \$(compgen -W "\${valorate_opts}" -- "\${cur}") ) ;;
      esac
      ;;
    export)
      case "\${prev}" in
        --from|-f) _filedir '*.json' ;;
        --out|-o)  _filedir -d ;;
        *)         COMPREPLY=( \$(compgen -W "\${export_opts}" -- "\${cur}") ) ;;
      esac
      ;;
    completion)
      COMPREPLY=( \$(compgen -W "\${completion_shells}" -- "\${cur}") )
      ;;
    *)
      COMPREPLY=( \$(compgen -W "\${subcommands} \${global_opts}" -- "\${cur}") )
      ;;
  esac
}

complete -F _byebut_complete byebut
complete -F _byebut_complete "node dist/main.js"
`;
}

function getZshCompletion(): string {
  return `#compdef byebut
# ByeBut Valuation System — Zsh completion
# Add to ~/.zshrc:
#   eval "$(node dist/main.js completion zsh)"
# Or load via fpath:
#   source <(node dist/main.js completion zsh)

_byebut() {
  local context state line
  typeset -A opt_args

  _arguments -C \\
    '(-h --help)'{-h,--help}'[Show help]' \\
    '(-v --verbose)'{-v,--verbose}'[Verbose logging]' \\
    '(-j --json)'{-j,--json}'[Output JSON to stdout]' \\
    '1: :_byebut_subcommands' \\
    '*::args:->args'

  case \$state in
    args)
      case \$words[1] in
        analyze)  _byebut_analyze  ;;
        valorate) _byebut_valorate ;;
        export)   _byebut_export   ;;
        completion) _byebut_completion ;;
      esac
      ;;
  esac
}

_byebut_subcommands() {
  local subcommands
  subcommands=(
    'analyze:Scan + analyze workspace (no valuation)'
    'valorate:Full pipeline: scan → analyze → calculate → report'
    'export:Generate reports from existing analysis JSON'
    'completion:Print shell completion script'
    'help:Show help'
  )
  _describe 'subcommand' subcommands
}

_byebut_analyze() {
  _arguments \\
    '(-w --workspace)'{-w,--workspace}'[Workspace path]:directory:_files -/' \\
    '(-c --config)'{-c,--config}'[Config YAML]:file:_files -g "*.yaml"' \\
    '(-j --json)'{-j,--json}'[Output JSON to stdout]' \\
    '(-v --verbose)'{-v,--verbose}'[Verbose logging]' \\
    '(-h --help)'{-h,--help}'[Show help]'
}

_byebut_valorate() {
  _arguments \\
    '(-w --workspace)'{-w,--workspace}'[Workspace path]:directory:_files -/' \\
    '(-c --config)'{-c,--config}'[Config YAML]:file:_files -g "*.yaml"' \\
    '--dry-run[Skip writing output files]' \\
    '(-j --json)'{-j,--json}'[Output JSON to stdout]' \\
    '(-i --interactive)'{-i,--interactive}'[Interactive mode]' \\
    '(-v --verbose)'{-v,--verbose}'[Verbose logging]' \\
    '(-h --help)'{-h,--help}'[Show help]'
}

_byebut_export() {
  _arguments \\
    '(-f --from)'{-f,--from}'[Analysis JSON file (or - for stdin)]:file:_files -g "*.json"' \\
    '(-o --out)'{-o,--out}'[Output directory]:directory:_files -/' \\
    '--dry-run[Skip writing files]' \\
    '(-j --json)'{-j,--json}'[Output JSON to stdout]' \\
    '(-v --verbose)'{-v,--verbose}'[Verbose logging]' \\
    '(-h --help)'{-h,--help}'[Show help]'
}

_byebut_completion() {
  local shells
  shells=('bash' 'zsh')
  _describe 'shell' shells
}

_byebut "\$@"
`;
}

// ─── Entry point ──────────────────────────────────────────────────────────────

export async function main(): Promise<void> {
  const args = parseArgs(process.argv);

  if (args.help) {
    printHelp(args.subcommand !== 'help' ? args.subcommand : undefined);
    return;
  }

  if (args.verbose) {
    process.env.LOG_LEVEL = 'debug';
  }

  // Silence logger when outputting JSON to stdout (avoid mixing log + JSON)
  if (args.json) {
    process.env.LOG_LEVEL = 'warn';
  }

  // Interactive: fill in missing args before executing
  if (args.interactive && (args.subcommand === 'valorate' || args.subcommand === 'analyze')) {
    const inputs = await promptInteractive(args);
    args.workspace = inputs.workspace;
    if (inputs.config) args.config = inputs.config;
  }

  try {
    switch (args.subcommand) {
      case 'analyze':
        await runAnalyze(args);
        break;
      case 'valorate':
        await runValorate(args);
        break;
      case 'export':
        await runExport(args);
        break;
      case 'completion':
        runCompletion(args.completionShell);
        break;
      default:
        printHelp();
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Error fatal: ${msg}\n`);
    if (args.verbose && err instanceof Error && err.stack) {
      process.stderr.write(err.stack + '\n');
    }
    process.exitCode = 1;
  }
}

// Execute when run directly (CommonJS check)
if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
