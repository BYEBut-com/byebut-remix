/**
 * Avatar Mint Routes — acuñación server-side de avatares forge.
 *
 * POST /api/v1/avatars/mint    → registra + ancla el ForgeSpec en ByeBut
 *                                Chain L1 (attestation kind `avatar_mint`).
 * GET  /api/v1/avatars/mints   → lista los mints del usuario autenticado.
 * GET  /api/v1/avatars/mints/:specHash → detalle de un mint.
 *
 * Contrato: docs/AVATAR_MINT_CONTRACT_2026-11-24.md
 * - spec_hash = SHA-256 del ForgeSpec canónico (JSON claves ordenadas) —
 *   lo recalcula el SERVER (autoritativo); el del cliente se verifica.
 * - Idempotente por (user_id, spec_hash): re-mintear devuelve el registro.
 * - Cadena: ByeBut Chain L1 (single-node ledger verificable). `token_id`
 *   = anchor_id de la attestation; `status='minted'` solo si el anclaje
 *   respondió OK — si el sidecar está caído queda 'registered' honesto.
 */

import * as express from 'express';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { authenticateUser, extractJWT, type AuthenticatedRequest } from '../middleware/auth.js';
import { supabaseAdmin } from '../services/supabaseClient.js';
import { anchorOnChainAudited } from '../services/chainAnchor.js';
import { logger } from '../services/logger.js';

const router = express.Router();
router.use(extractJWT(), authenticateUser());

const TABLE = 'avatar_mints';
const CHAIN = 'byebut-l1';
const CONTRACT = 'avatar-forge-v1';
const ANCHOR_KIND = 'avatar_mint';

// ── Validación del ForgeSpec (espejo de landing-next avatarForge.ts) ──

const ForgeSpecSchema = z.object({
  seed: z.string().min(1).max(128),
  name: z.string().min(1).max(80),
  rig: z.record(z.string(), z.unknown()),
  voiceDesign: z.record(z.string(), z.unknown()).optional(),
});

const MintBodySchema = z.object({
  spec: ForgeSpecSchema,
  spec_hash: z.string().max(80).optional(),
});

// ── spec_hash autoritativo (mismo algoritmo que avatarMint.ts) ──

function canonicalize(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonicalize);
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    const src = v as Record<string, unknown>;
    for (const k of Object.keys(src).sort()) out[k] = canonicalize(src[k]);
    return out;
  }
  return v;
}

export function avatarSpecHashServer(spec: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(canonicalize(spec)))
    .digest('hex');
}

function avatarMetadata(spec: z.infer<typeof ForgeSpecSchema>, specHash: string) {
  const rig = spec.rig;
  const rawPalette = rig.palette;
  const p =
    rawPalette && typeof rawPalette === 'object' && !Array.isArray(rawPalette)
      ? (rawPalette as Record<string, unknown>)
      : {};
  const character = typeof rig.character === 'string' ? rig.character : undefined;
  const variant = typeof rig.appearance_variant === 'number' ? rig.appearance_variant : undefined;
  const hex = (n: unknown) => `#${(typeof n === 'number' ? n : 0).toString(16).padStart(6, '0')}`;
  return {
    name: `${spec.name} · ByeBut Avatar`,
    description: character
      ? `Avatar 3D de ByeBut forjado por seed "${spec.seed}" con personaje ${character}.`
      : `Avatar procedural forjado por seed "${spec.seed}".`,
    image: `byebut://avatar3d/spec/${specHash.slice(0, 16)}`,
    attributes: [
      { trait_type: 'Seed', value: spec.seed },
      { trait_type: 'Name', value: spec.name },
      ...(character ? [{ trait_type: 'Character', value: character }] : []),
      ...(variant !== undefined ? [{ trait_type: 'Variant', value: variant }] : []),
      { trait_type: 'Shell', value: hex(p.shell) },
      { trait_type: 'Accent', value: hex(p.accent) },
      { trait_type: 'Primary', value: hex(p.primary) },
      { trait_type: 'Glow', value: hex(p.glow) },
      { trait_type: 'VoiceDesign', value: JSON.stringify(spec.voiceDesign ?? {}) },
    ],
  };
}

interface MintRow {
  spec_hash: string;
  name: string;
  status: string;
  chain: string | null;
  contract: string | null;
  token_id: string | null;
  spec?: unknown;
  metadata: unknown;
  created_at: string;
}

function rowToRecord(r: MintRow) {
  return {
    specHash: r.spec_hash,
    name: r.name,
    status: r.status,
    chain: r.chain ?? undefined,
    contract: r.contract ?? undefined,
    tokenId: r.token_id ?? undefined,
    spec: r.spec ?? undefined,
    metadata: r.metadata ?? undefined,
    createdAt: r.created_at,
  };
}

// ── POST /mint ──

router.post('/mint', async (req: AuthenticatedRequest, res) => {
  const parsed = MintBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'BAD_REQUEST',
      message: 'spec inválido',
      details: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    return;
  }

  const { spec } = parsed.data;
  const specHash = avatarSpecHashServer(spec);

  // Si el cliente mandó spec_hash y no coincide → rechazar (ID no autoritativo).
  if (parsed.data.spec_hash && parsed.data.spec_hash !== specHash) {
    res.status(400).json({
      error: 'SPEC_HASH_MISMATCH',
      message: 'spec_hash del cliente no coincide con el SHA-256 canónico del spec',
      spec_hash: specHash,
    });
    return;
  }

  const userId = req.user!.id;
  const metadata = avatarMetadata(spec, specHash);

  try {
    // Idempotencia: si ya existe (cualquier status), devolverlo salvo que
    // esté 'registered' → reintentar el anclaje.
    const { data: existing } = await supabaseAdmin
      .from(TABLE)
      .select('spec_hash,name,status,chain,contract,token_id,spec,metadata,created_at')
      .eq('user_id', userId)
      .eq('spec_hash', specHash)
      .maybeSingle();

    if (existing && existing.status === 'minted') {
      res.status(200).json({ ...rowToRecord(existing as MintRow), idempotent: true });
      return;
    }

    // Upsert del registro (registered o re-use del existente).
    const { data: row, error: upsertError } = await supabaseAdmin
      .from(TABLE)
      .upsert(
        {
          user_id: userId,
          spec,
          spec_hash: specHash,
          name: spec.name,
          status: 'registered',
          metadata,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,spec_hash' }
      )
      .select('spec_hash,name,status,chain,contract,token_id,spec,metadata,created_at')
      .single();

    if (upsertError || !row) {
      logger.error('[avatars/mint] upsert falló', { error: upsertError?.message, userId });
      res.status(500).json({ error: 'DB_ERROR', message: 'No se pudo registrar el mint' });
      return;
    }

    // Anclaje en ByeBut Chain L1 — NUNCA bloquea: si el sidecar cae,
    // el mint queda 'registered' (contrato lo permite).
    const anchor = await anchorOnChainAudited(
      {
        kind: ANCHOR_KIND,
        ref_id: specHash,
        userId,
        payload: {
          spec_hash: specHash,
          name: spec.name,
          user_id: userId,
          chain: CHAIN,
          contract: CONTRACT,
          metadata,
        },
      },
      req
    );

    if (anchor?.attestation?.hash) {
      const { data: minted } = await supabaseAdmin
        .from(TABLE)
        .update({
          status: 'minted',
          chain: CHAIN,
          contract: CONTRACT,
          token_id: anchor.attestation.anchor_id ?? anchor.attestation.hash,
          metadata: { ...metadata, anchor_hash: anchor.attestation.hash },
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', userId)
        .eq('spec_hash', specHash)
        .select('spec_hash,name,status,chain,contract,token_id,spec,metadata,created_at')
        .single();

      res.status(201).json({
        ...rowToRecord((minted ?? row) as MintRow),
        anchored: true,
        anchor_hash: anchor.attestation.hash,
      });
      return;
    }

    // Sidecar caído / anchor falló → registered honesto.
    res.status(201).json({
      ...rowToRecord(row as MintRow),
      anchored: false,
      message: 'Registro creado; anclaje en cadena no disponible (reintentar luego)',
    });
  } catch (error) {
    logger.error('[avatars/mint] error inesperado', {
      error: error instanceof Error ? error.message : String(error),
      userId,
    });
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Error al mintear avatar' });
  }
});

// ── GET /mints ──

router.get('/mints', async (req: AuthenticatedRequest, res) => {
  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .select('spec_hash,name,status,chain,contract,token_id,spec,metadata,created_at')
    .eq('user_id', req.user!.id)
    .order('created_at', { ascending: false });

  if (error) {
    res.status(500).json({ error: 'DB_ERROR', message: error.message });
    return;
  }
  res.json({ mints: (data ?? []).map((r) => rowToRecord(r as MintRow)) });
});

// ── GET /mints/:specHash ──

router.get('/mints/:specHash', async (req: AuthenticatedRequest, res) => {
  const { data, error } = await supabaseAdmin
    .from(TABLE)
    .select('spec_hash,name,status,chain,contract,token_id,spec,metadata,created_at')
    .eq('user_id', req.user!.id)
    .eq('spec_hash', req.params.specHash)
    .maybeSingle();

  if (error) {
    res.status(500).json({ error: 'DB_ERROR', message: error.message });
    return;
  }
  if (!data) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Mint no encontrado' });
    return;
  }
  res.json(rowToRecord(data as MintRow));
});

export default router;
