/**
 * Admin Routes - Capability Packs Marketplace (read-only)
 *
 * Lista los packs declarados en config/packs/<name>/pack.json y los cruza con
 * el registry de instalados `.agents/packs/installed.json` (firma AgentCredential).
 * La instalación/validación sigue siendo CLI (`scripts/packs/pack.mjs`);
 * este router expone el estado para el dashboard interno.
 */

import express, { Request, Response } from 'express';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAuth, requireAdmin } from '../../middleware/auth.js';
import { asyncHandler } from '../../middleware/errorHandler.js';

const router = express.Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..', '..', '..');
const PACKS_DIR = join(ROOT, 'config', 'packs');
const INSTALLED_FILE = join(ROOT, '.agents', 'packs', 'installed.json');

interface PackComponentCounts {
  skills: number;
  rules: number;
  missions: number;
  hooks: number;
  agents: number;
  mcp: number;
}

function countComponents(components: Record<string, unknown[] | undefined>): PackComponentCounts {
  return {
    skills: components.skills?.length ?? 0,
    rules: components.rules?.length ?? 0,
    missions: components.missions?.length ?? 0,
    hooks: components.hooks?.length ?? 0,
    agents: components.agents?.length ?? 0,
    mcp: components.mcp?.length ?? 0,
  };
}

function loadInstalled(): Record<
  string,
  {
    version?: string;
    installed_at?: string;
    signature?: { status?: string; vc_id?: string; agent_did?: string; expires_at?: string };
  }
> {
  try {
    if (!existsSync(INSTALLED_FILE)) return {};
    const raw = JSON.parse(readFileSync(INSTALLED_FILE, 'utf8'));
    return raw.packs ?? {};
  } catch {
    return {};
  }
}

router.get(
  '/',
  requireAuth,
  requireAdmin,
  asyncHandler(async (_req: Request, res: Response) => {
    const installed = loadInstalled();
    const packs: unknown[] = [];

    if (existsSync(PACKS_DIR)) {
      for (const dir of readdirSync(PACKS_DIR, { withFileTypes: true })) {
        if (!dir.isDirectory()) continue;
        const packFile = join(PACKS_DIR, dir.name, 'pack.json');
        if (!existsSync(packFile)) continue;
        try {
          const spec = JSON.parse(readFileSync(packFile, 'utf8'));
          const inst = installed[spec.name ?? dir.name];
          packs.push({
            name: spec.name ?? dir.name,
            version: spec.version ?? null,
            description: spec.description ?? null,
            kind: spec.kind ?? null,
            author: spec.author ?? null,
            license: spec.license ?? null,
            requires: spec.requires ?? null,
            endpoints: spec.endpoints ?? null,
            components: countComponents(spec.components ?? {}),
            component_lists: spec.components ?? {},
            signature: spec.signature ?? null,
            installed: Boolean(inst),
            installed_version: inst?.version ?? null,
            installed_at: inst?.installed_at ?? null,
            install_signature_status: inst?.signature?.status ?? null,
            install_vc_id: inst?.signature?.vc_id ?? null,
            install_agent_did: inst?.signature?.agent_did ?? null,
            install_expires_at: inst?.signature?.expires_at ?? null,
          });
        } catch (err) {
          packs.push({
            name: dir.name,
            parse_error: err instanceof Error ? err.message : String(err),
            installed: Boolean(installed[dir.name]),
          });
        }
      }
    }

    // Packs instalados cuyo pack.json ya no existe en config/packs (huérfanos).
    for (const [name, inst] of Object.entries(installed)) {
      if (packs.some((p) => (p as { name?: string }).name === name)) continue;
      packs.push({
        name,
        installed: true,
        installed_version: inst.version ?? null,
        installed_at: inst.installed_at ?? null,
        install_signature_status: inst.signature?.status ?? null,
        missing_spec: true,
      });
    }

    res.json({
      packs,
      total: packs.length,
      installed_count: packs.filter((p) => (p as { installed?: boolean }).installed).length,
    });
  })
);

export default router;
