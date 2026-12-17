/**
 * Battery stats compartidas — inventario de .agents/training (JSONL).
 *
 * Extraído de server/routes/system.ts para que el Compass (y cualquier
 * consumidor futuro) use la MISMA fuente sin duplicar el walk del FS.
 */

import fs from 'node:fs';
import path from 'node:path';
import { classifyMemory, type MemoryTier } from '../lib/memoryTier.js';

export function repoRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, '.agents', 'data'))) return cwd;
  const parent = path.dirname(cwd);
  if (fs.existsSync(path.join(parent, '.agents', 'data'))) return parent;
  return cwd;
}

export interface BatteryFileStat {
  path: string;
  size_bytes: number;
  mtime: string;
  records?: number;
  /** Tier de la jerarquía de memoria (memoryTier.ts) — l2_cache si está
   *  caliente (<24h), disk si está frío. La battery ES el L2 del sistema. */
  tier?: MemoryTier;
}

export interface BatteryStats {
  files: BatteryFileStat[];
  total_files: number;
  total_bytes: number;
  total_records?: number;
}

function countLines(file: string): number {
  // Buffer scan — 140MB tarda ~1s, aceptable para endpoint admin.
  const buf = fs.readFileSync(file);
  let n = 0;
  for (let i = 0; i < buf.length; i++) if (buf[i] === 10) n++;
  return n;
}

/**
 * Inventario de la battery canónica de entrenamiento.
 * `withCounts` cuenta líneas JSONL por archivo (caro en batteries grandes).
 */
export function getBatteryStats(withCounts = false): BatteryStats {
  const root = path.join(repoRoot(), '.agents', 'training');
  if (!fs.existsSync(root)) {
    return { files: [], total_files: 0, total_bytes: 0, total_records: 0 };
  }

  const files: BatteryFileStat[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'quarantine') walk(full); // cuarentena no cuenta como battery activa
      } else if (entry.name.endsWith('.jsonl')) {
        const st = fs.statSync(full);
        const ageHours = (Date.now() - st.mtimeMs) / 3600_000;
        const item: BatteryFileStat = {
          path: path.relative(root, full).replace(/\\/g, '/'),
          size_bytes: st.size,
          mtime: st.mtime.toISOString(),
          // Jerarquía de memoria: archivos calientes (<24h) y <64MB son
          // l2_cache (se sirven seguido); el resto es disco frío.
          tier: classifyMemory({
            accesses_per_hour: ageHours < 24 ? 2 : 0.01,
            size_bytes: st.size,
          }),
        };
        if (withCounts) {
          try {
            item.records = countLines(full);
          } catch {
            /* archivo bloqueado — size igual sirve */
          }
        }
        files.push(item);
      }
    }
  };
  walk(root);
  files.sort((a, b) => b.size_bytes - a.size_bytes);
  return {
    files,
    total_files: files.length,
    total_bytes: files.reduce((s, f) => s + f.size_bytes, 0),
    total_records: withCounts ? files.reduce((s, f) => s + (f.records ?? 0), 0) : undefined,
  };
}
