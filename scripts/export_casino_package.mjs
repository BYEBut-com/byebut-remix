#!/usr/bin/env node
/**
 * export_casino_package.mjs — Exporta paquetes de juegos de casino B2B.
 *
 * Para cada juego del catálogo del rust-game-dev-sidecar genera un
 * directorio vendible:
 *
 *   <out>/<game_id>/
 *     package.json      — ficha comercial (manifest + commit + licencia)
 *     manifest.json     — GameManifest completo (tema, math, assets)
 *     math.json         — config matemática completa (paytable/symbols
 *                         o crash config) + spec de fairness
 *     INTEGRATION.md    — guía de integración para el operador
 *
 * Uso:
 *   node scripts/export_casino_package.mjs [--base URL] [--out DIR]
 *       [--game ID|all] [--key KEY] [--reveal]
 *
 * --reveal incluye server_seed_hex en math.json — SOLO para auditoría
 * interna. Nunca exportar seeds a clientes: el commit ya permite verificar.
 *
 * Requiere el sidecar vivo: rust-game-dev-sidecar en :8090 (o --base).
 * Auth: header X-Sidecar-Key (--key o env SIDECAR_API_KEY).
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
function arg(name, fallback) {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
}
const has = (name) => args.includes(`--${name}`);

const BASE = arg('base', 'http://127.0.0.1:8090').replace(/\/$/, '');
const OUT = arg('out', 'packages/byebut-games');
const GAME = arg('game', 'all');
const KEY = arg('key', process.env.SIDECAR_API_KEY || '');
const REVEAL = has('reveal');

const API = `${BASE}/api/v1/game-dev/casino`;

async function api(path) {
  const res = await fetch(`${API}${path}`, {
    headers: KEY ? { 'X-Sidecar-Key': KEY } : {},
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path} → HTTP ${res.status}: ${data.error || res.statusText}`);
  return data;
}

function integrationMd(pkg, detail) {
  const m = detail.manifest;
  return `# ${m.name} — Paquete de juego ByeBut Games

> **Marca**: ByeBut Games — isotipo \`BrandMark\` (ficha de casino dorada con
> filo esmeralda y "B" grabado; SVG en
> \`landing-next/src/components/ide/casino/BrandMark.tsx\`, replicable como
> imagen estática para materiales del operador).
> Sitio de producto: https://byebut.com/games

**game_id**: \`${m.game_id}\` · **type**: \`${m.type}\` · **version**: \`${m.version}\`
**Licencia**: \`${m.license}\` — play-money/B2B. Uso comercial sujeto a acuerdo.
**RTP objetivo**: ${(m.math.rtp_target * 100).toFixed(1)}% · **Volatilidad**: ${m.math.volatility}
**Apuestas**: ${m.math.min_bet}–${m.math.max_bet} · **Máx. win**: ${m.math.max_win_x}x

## Tema ByeBut Games

Paleta oficial de la marca para skins, UI y materiales:

| Token | Color | Uso |
|---|---|---|
| Oro primario | \`#F5C542\` | Acentos, fichas, highlights, CTAs |
| Oro suave | \`rgba(245,197,66,0.35)\` | Brillos, halos, bordes |
| Esmeralda | \`#10B981\` | Feltro, estados OK, secundario |
| Esmeralda oscuro | \`#065F46\` | Degradados de fondo, bordes |
| Zinc | \`#09090B\` / \`#18181B\` | Fondos, marcos de máquina |

Temas de skin disponibles: \`olympus\` (default, oro/esmeralda),
\`vegas\` (rojo/crema), \`neon\` (cyan/violeta), \`fruit\` (tropical) y
\`crypto\` (acento Bitcoin \`#F0B90B\`). La matemática del juego NO cambia
entre skins: solo marco, fichas y badges.

## Contenido del paquete

| Archivo | Contenido |
|---|---|
| \`manifest.json\` | Metadatos completos: tema (paleta, symbol_set), math spec, assets, flags de fairness |
| \`math.json\` | Matemática ejecutable: paytable/symbols (slots) o crash config + spec de fairness |
| \`package.json\` | Ficha comercial: commit público, nonce inicial, fecha de exportación |

## Fairness verificable (provably fair)

El motor usa commit-reveal:\n
1. \`server_seed_commit = blake3(server_seed)\` — publicado en \`package.json\`
   y en \`GET /api/v1/game-dev/casino/games/${m.game_id}\` → \`server_seed_commit\`.
2. Cada round se deriva de \`blake3(server_seed | client_seed | nonce)\`
   (ChaCha20Rng). Mismo triple → mismo resultado, siempre.
3. Verificación: \`POST /api/v1/game-dev/casino/games/${m.game_id}/verify\`
   con \`{nonce, bet, client_seed, bets?, cashout?}\` reproduce el round
   sin mutar estado. Con \`?reveal=true\` en el GET se expone
   \`server_seed_hex\` para auditoría (rotar después).

## Integración (operador licencido)

- **Demo/API**: consumir \`/api/v1/game-dev/casino/*\` del sidecar
  (proxy Express en \`/api/v1/game-dev/casino/*\`).
- **Motor propio**: la matemática es determinista y portable — replicar
  \`blake3(seed|client|nonce)\` → ChaCha20Rng → algoritmo del juego
  (ver \`math.json\` para paytable/config exacta).
- **Assets**: \`manifest.json → assets[]\` referencia asset_ids generados
  por \`/api/v1/assets/generate\` con \`genre:"casino"\` (chroma magenta +
  trim, ver docs/GAME_GENRE_PLAYBOOKS.md).

## Disclaimer

**Licencia play-money/B2B**: este paquete NO incluye operación de apuestas
con dinero real ni licencia de juego. Las fichas son de juego sin valor
monetario; cualquier implementación con dinero real es responsabilidad
exclusiva del operador licenciado, quien asume sus obligaciones
regulatorias (KYC/AML, geolocalización, límites, edad mínima) en su
jurisdicción. Ver docs/CASINO_GAMES.md §Limitaciones.
`;
}

async function main() {
  const { games } = await api('/games');
  const targets = GAME === 'all' ? games : games.filter((g) => g.game_id === GAME || g.name === GAME);
  if (targets.length === 0) {
    console.error(`No games matched "${GAME}". Available: ${games.map((g) => g.game_id).join(', ')}`);
    process.exit(1);
  }
  for (const g of targets) {
    const detail = await api(`/games/${g.game_id}?config=1${REVEAL ? '&reveal=true' : ''}`);
    const dir = join(OUT, g.game_id);
    mkdirSync(dir, { recursive: true });

    const packageJson = {
      game_id: g.game_id,
      name: g.name,
      type: g.type,
      version: detail.manifest.version,
      license: detail.manifest.license,
      provably_fair: true,
      server_seed_commit: detail.server_seed_commit,
      next_nonce: detail.next_nonce,
      exported_at: new Date().toISOString(),
      exporter: 'byebut-games',
    };
    const mathJson = {
      fairness: {
        algorithm: 'blake3 commit-reveal + ChaCha20Rng',
        server_seed_commit: detail.server_seed_commit,
        derivation: 'blake3(server_seed | client_seed | nonce)',
        ...(REVEAL && detail.server_seed_hex ? { server_seed_hex: detail.server_seed_hex, AUDIT_ONLY: 'seed expuesta — no distribuir' } : {}),
      },
      config: detail.config ?? null,
    };

    writeFileSync(join(dir, 'package.json'), JSON.stringify(packageJson, null, 2) + '\n');
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify(detail.manifest, null, 2) + '\n');
    writeFileSync(join(dir, 'math.json'), JSON.stringify(mathJson, null, 2) + '\n');
    writeFileSync(join(dir, 'INTEGRATION.md'), integrationMd(g, detail));

    console.log(`✓ ${g.game_id} → ${dir}`);
  }
  console.log(`Done: ${targets.length} package(s) in ${OUT}`);
}

main().catch((e) => {
  console.error('Export failed:', e.message);
  process.exit(1);
});
