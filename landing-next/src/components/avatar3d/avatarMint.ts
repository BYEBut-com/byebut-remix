/**
 * avatarMint — contrato de acuñación (mint) del avatar forge.
 *
 * El ForgeSpec es determinista por seed → el "activo" es el spec canónico.
 * `avatarSpecHash` produce el spec_hash (SHA-256 del JSON canónico) que
 * funciona como ID del mint y clave de idempotencia.
 *
 * Persistencia: tabla `public.avatar_mints` (RLS owner-only) si hay sesión
 * Supabase; si no, localStorage `byebut:avatar3d:mints`. Sin sesión el
 * registro es local — la firma on-chain llega cuando se defina cadena y
 * contrato (ver docs/AVATAR_MINT_CONTRACT_2026-11-24.md).
 */

import type { ForgeSpec } from './avatarForge';

export type AvatarMintStatus = 'registered' | 'minted' | 'failed';

export interface AvatarMintRecord {
  specHash: string;
  name: string;
  status: AvatarMintStatus;
  chain?: string;
  contract?: string;
  tokenId?: string;
  createdAt: string;
  /** Spec completo cuando el registro viene del server (GET /mints). */
  spec?: ForgeSpec;
  /** Solo cuando el mint pasó por POST /api/v1/avatars/mint (anclaje L1). */
  anchored?: boolean;
  anchorHash?: string;
}

const TABLE = 'avatar_mints';
const LOCAL_KEY = 'byebut:avatar3d:mints';

// JSON canónico: ordena claves recursivamente → mismo spec, mismo hash.
function canonicalize(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonicalize);
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    const src = v as Record<string, unknown>;
    for (const k of Object.keys(src).sort()) {
      out[k] = canonicalize(src[k]);
    }
    return out;
  }
  return v;
}

export function canonicalSpecJson(spec: ForgeSpec): string {
  return JSON.stringify(canonicalize(spec));
}

// Fallback sin WebCrypto: FNV-1a 32-bit (ID estable, NO criptográfico).
function fnv1a32Hex(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export async function avatarSpecHash(spec: ForgeSpec): Promise<string> {
  const json = canonicalSpecJson(spec);
  try {
    if (globalThis.crypto?.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(json));
      return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch {
    /* cae al fallback */
  }
  return `fnv32:${fnv1a32Hex(json)}`;
}

const hex = (n: number | undefined) => `#${(n ?? 0).toString(16).padStart(6, '0')}`;

/** Metadata estilo ERC-721 del avatar (image = URI del spec, no render aún). */
export function avatarMetadata(spec: ForgeSpec, specHash: string) {
  const p = spec.rig.palette ?? {};
  const character = spec.rig.character;
  const variant = spec.rig.appearance_variant;
  return {
    name: `${spec.name} · ByeBut Avatar`,
    description: character
      ? `Avatar 3D de ByeBut forjado por seed "${spec.seed}" con personaje ${character}.`
      : `Avatar procedural forjado por seed "${spec.seed}". Paleta y voice design deterministas.`,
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
      { trait_type: 'VoiceDesign', value: JSON.stringify(spec.voiceDesign) },
    ],
  };
}

interface MintRow {
  spec_hash: string;
  name: string;
  status: AvatarMintStatus;
  chain: string | null;
  contract: string | null;
  token_id: string | null;
  spec?: ForgeSpec | null;
  created_at: string;
}

function rowToRecord(r: MintRow): AvatarMintRecord {
  return {
    specHash: r.spec_hash,
    name: r.name,
    status: r.status,
    chain: r.chain ?? undefined,
    contract: r.contract ?? undefined,
    tokenId: r.token_id ?? undefined,
    spec: r.spec ?? undefined,
    createdAt: r.created_at,
  };
}

// ── Persistencia local (fallback sin sesión Supabase) ────────────────

function loadLocalMints(): Record<string, AvatarMintRecord> {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, AvatarMintRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalMints(mints: Record<string, AvatarMintRecord>): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(mints));
  } catch {
    /* storage bloqueado: el registro es best-effort */
  }
}

async function supabaseClient() {
  try {
    const mod = await import('@/lib/supabase');
    return mod.supabase ?? null;
  } catch {
    return null;
  }
}

interface ServerMintResponse {
  specHash?: string;
  spec_hash?: string;
  name?: string;
  status?: AvatarMintStatus;
  chain?: string | null;
  contract?: string | null;
  tokenId?: string | null;
  token_id?: string | null;
  spec?: ForgeSpec | null;
  createdAt?: string;
  created_at?: string;
  anchored?: boolean;
  anchor_hash?: string;
  idempotent?: boolean;
}

function serverRowToRecord(r: ServerMintResponse): AvatarMintRecord {
  return {
    specHash: r.specHash ?? r.spec_hash ?? '',
    name: r.name ?? '',
    status: r.status ?? 'registered',
    chain: r.chain ?? undefined,
    contract: r.contract ?? undefined,
    tokenId: r.tokenId ?? r.token_id ?? undefined,
    spec: r.spec ?? undefined,
    createdAt: r.createdAt ?? r.created_at ?? new Date().toISOString(),
    anchored: r.anchored,
    anchorHash: r.anchor_hash,
  };
}

/**
 * Mint server-side: POST /api/v1/avatars/mint → registro en avatar_mints +
 * anclaje en ByeBut Chain L1 (status 'minted' si el anclaje responde).
 * Devuelve null si el endpoint no existe / falla — el caller cae al flujo
 * local (upsert Supabase 'registered' o localStorage).
 */
async function mintViaServer(spec: ForgeSpec, specHash: string): Promise<AvatarMintRecord | null> {
  try {
    const { authenticatedFetch } = await import('@/lib/api');
    const res = await authenticatedFetch('/api/v1/avatars/mint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ spec, spec_hash: specHash }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as ServerMintResponse;
    const rec = serverRowToRecord(json);
    return rec.specHash ? rec : null;
  } catch {
    return null;
  }
}

/**
 * Registra el mint del avatar. Idempotente por (user_id, spec_hash):
 * mintear dos veces el mismo avatar devuelve el registro existente.
 */
export async function registerAvatarMint(
  spec: ForgeSpec,
  specHash?: string
): Promise<AvatarMintRecord> {
  const hash = specHash ?? (await avatarSpecHash(spec));

  // 1) Mint real server-side (auth requerida). Si hay sesión y el endpoint
  //    responde, el registro queda anclado en L1 (status 'minted').
  const supabase = await supabaseClient();
  const session = supabase ? (await supabase.auth.getSession()).data.session : null;
  if (session?.user?.id) {
    const serverRec = await mintViaServer(spec, hash);
    if (serverRec) return serverRec;
  }

  // 2) Fallback: upsert directo a avatar_mints (status 'registered', sin
  //    anclaje) si hay sesión Supabase.
  try {
    if (supabase) {
      const uid = session?.user?.id;
      if (uid) {
        const { data, error } = await supabase
          .from(TABLE)
          .upsert(
            {
              user_id: uid,
              spec,
              spec_hash: hash,
              name: spec.name,
              status: 'registered',
              metadata: avatarMetadata(spec, hash),
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'user_id,spec_hash' }
          )
          .select('spec_hash,name,status,chain,contract,token_id,spec,created_at')
          .maybeSingle();
        if (!error && data) return rowToRecord(data as MintRow);
      }
    }
  } catch {
    /* offline / tabla inexistente: cae a local */
  }
  const mints = loadLocalMints();
  const existing = mints[hash];
  if (existing) return existing;
  const rec: AvatarMintRecord = {
    specHash: hash,
    name: spec.name,
    status: 'registered',
    createdAt: new Date().toISOString(),
    spec,
  };
  mints[hash] = rec;
  saveLocalMints(mints);
  return rec;
}

/**
 * Lista todos los mints del usuario: server (GET /api/v1/avatars/mints,
 * con spec para la vitrina) mergeado con el fallback localStorage.
 * Server gana por specHash (datos más completos: token_id, anchor).
 */
export async function listAvatarMints(): Promise<AvatarMintRecord[]> {
  const byHash = new Map<string, AvatarMintRecord>();
  // Local primero (siempre disponible), server pisa con datos reales.
  for (const rec of Object.values(loadLocalMints())) byHash.set(rec.specHash, rec);
  try {
    const { authenticatedFetch } = await import('@/lib/api');
    const res = await authenticatedFetch('/api/v1/avatars/mints', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as { mints?: ServerMintResponse[] };
      for (const r of data?.mints ?? []) {
        const rec = serverRowToRecord(r);
        if (rec.specHash) byHash.set(rec.specHash, rec);
      }
    }
  } catch {
    /* sin sesión / server caído: queda lo local */
  }
  return [...byHash.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Estado actual del mint de un spec_hash (null si nunca se registró). */
export async function getAvatarMint(specHash: string): Promise<AvatarMintRecord | null> {
  try {
    const supabase = await supabaseClient();
    if (supabase) {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const uid = session?.user?.id;
      if (uid) {
        const { data } = await supabase
          .from(TABLE)
          .select('spec_hash,name,status,chain,contract,token_id,spec,created_at')
          .eq('user_id', uid)
          .eq('spec_hash', specHash)
          .maybeSingle();
        if (data) return rowToRecord(data as MintRow);
      }
    }
  } catch {
    /* cae a local */
  }
  return loadLocalMints()[specHash] ?? null;
}
