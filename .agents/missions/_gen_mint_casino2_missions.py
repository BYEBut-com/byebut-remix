# -*- coding: utf-8 -*-
"""Genera las misiones casino-host-3d-final y avatar-mint-v1."""
import io, json, os

OUT = os.path.join(os.path.dirname(__file__))

def patch(path, edits):
    return {
        "agent_name": "PatchAgent",
        "task_type": "code_patch",
        "parameters": {"file_path": path, "edits": edits},
    }

def write(path, desc, content, mode="Create", task_type="write_code"):
    return {
        "agent_name": "WorkspaceWriterAgent",
        "task_type": task_type,
        "parameters": {
            "task_id": path.replace("/", "-").replace(".", "-"),
            "file_path": path,
            "mode": mode,
            "description": desc,
            "content": content,
        },
    }

def mission(name, desc, goal, steps):
    return {
        "name": name,
        "description": desc,
        "goal": goal,
        "domain": "code",
        "deduce": False,
        "auto_execute": True,
        "stop_on_failure": False,
        "steps": steps,
    }

# ─────────────────────────────────────────────────────────────────────
# MISIÓN 1: casino-host-3d-final
# Un solo host 3D (CasinoHost3D) dentro de CasinoHost; el SVG se elimina.
# CasinoPanel ya no monta CasinoHost3D por separado.
# ─────────────────────────────────────────────────────────────────────

CH3D = "landing-next/src/components/ide/casino/CasinoHost3D.tsx"
CH = "landing-next/src/components/ide/casino/CasinoHost.tsx"
CP = "landing-next/src/components/ide/casino/CasinoPanel.tsx"

casino_steps = [
    patch(CH3D, [
        {
            "search": "import { CASINO_HOST_SPEC } from '@/components/avatar3d/avatarForge';",
            "replace": "import { CASINO_HOST_SPEC, type ForgeSpec } from '@/components/avatar3d/avatarForge';",
        },
        {
            "search": "const W = 132;\nconst H = 158;\nconst HOST_VOICE = 'bye-energia';",
            "replace": "const W = 132;\nconst H = 158;",
        },
        {
            "search": "interface Props {\n  event: CasinoHostEvent;\n  message?: string;\n  tick?: number;\n}\n\nexport function CasinoHost3D({ event, tick = 0 }: Props) {",
            "replace": "interface Props {\n  event: CasinoHostEvent;\n  message?: string;\n  tick?: number;\n  /** Frase a hablar — la pasa CasinoHost para sincronizar voz y burbuja. */\n  phrase?: string;\n  /** Spec del rig (paleta + voice design). Default: CASINO_HOST_SPEC. */\n  spec?: ForgeSpec;\n  /** voice_id del TTS Piper. Default: 'bye-energia'. */\n  voiceId?: string;\n  /** Escala CSS del canvas completo. Default: 1. */\n  scale?: number;\n}\n\nexport function CasinoHost3D({\n  event,\n  tick = 0,\n  phrase,\n  spec = CASINO_HOST_SPEC,\n  voiceId = 'bye-energia',\n  scale = 1,\n}: Props) {",
        },
        {
            "search": "  const apiRef = useRef<{\n    play: (e: Emote, phrase?: string) => void;\n  } | null>(null);",
            "replace": "  const apiRef = useRef<{\n    play: (e: Emote) => void;\n    speak: (text: string) => void;\n  } | null>(null);",
        },
        {
            "search": "      const rig: AvatarRig = buildAvatarRig(THREE, CASINO_HOST_SPEC.rig);",
            "replace": "      const rig: AvatarRig = buildAvatarRig(THREE, spec.rig);",
        },
        {
            "search": "      const playEmote = (e: Emote, phrase?: string) => {\n        if (e === 'idle') return;\n        activeEmote = e;\n        emoteStart = clock.getElapsedTime();\n        talkingUntil = emoteStart + Math.min(EMOTES[e].durationMs / 1000, 3.2);\n        if (phrase) {\n          void synthesizeAvatarSpeech(phrase, {\n            voiceId: HOST_VOICE,\n            design: CASINO_HOST_SPEC.voiceDesign,\n          }).then((audio) => {\n            if (!audio) return;\n            const dur = Number.isFinite(audio.duration) ? audio.duration : 2.5;\n            talkingUntil = clock.getElapsedTime() + Math.max(1.2, dur);\n            void audio.play().catch(() => {});\n          });\n        }\n      };\n      apiRef.current = { play: playEmote };",
            "replace": "      const playEmote = (e: Emote) => {\n        if (e === 'idle') return;\n        activeEmote = e;\n        emoteStart = clock.getElapsedTime();\n        talkingUntil = emoteStart + Math.min(EMOTES[e].durationMs / 1000, 3.2);\n      };\n\n      // TTS real: jaw sync con la duración del audio. La frase llega del\n      // CasinoHost (fallback inmediato + posible línea LLM).\n      const speak = (text: string) => {\n        void synthesizeAvatarSpeech(text, {\n          voiceId,\n          design: spec.voiceDesign,\n        }).then((audio) => {\n          if (!audio) return;\n          const dur = Number.isFinite(audio.duration) ? audio.duration : 2.5;\n          talkingUntil = clock.getElapsedTime() + Math.max(1.2, dur);\n          void audio.play().catch(() => {});\n        });\n      };\n      apiRef.current = { play: playEmote, speak };",
        },
        {
            "search": "    return () => {\n      disposed = true;\n      cleanup?.();\n    };\n  }, []);",
            "replace": "    return () => {\n      disposed = true;\n      cleanup?.();\n    };\n  }, [spec, voiceId]);",
        },
        {
            "search": "  // Evento → emote + frase hablada (dedup por kind+tick).\n  useEffect(() => {\n    const key = `${event}:${tick}`;\n    if (key === lastRef.current) return;\n    lastRef.current = key;\n    if (event === 'idle') return;\n    apiRef.current?.play(EVENT_EMOTE[event], pickPhrase(event));\n  }, [event, tick]);\n\n  return (\n    <div\n      ref={mountRef}\n      style={{ width: W, height: H, flexShrink: 0 }}\n      aria-label=\"Host 3D del casino\"\n      role=\"img\"\n    />\n  );",
            "replace": "  // Evento → emote (dedup por kind+tick). La voz va por el efecto\n  // de `phrase` para que burbuja y audio hablen la MISMA línea.\n  useEffect(() => {\n    const key = `${event}:${tick}`;\n    if (key === lastRef.current) return;\n    lastRef.current = key;\n    if (event === 'idle') return;\n    apiRef.current?.play(EVENT_EMOTE[event]);\n  }, [event, tick]);\n\n  // Frase → TTS con debounce de 1.8s: si el LLM enriquece la línea antes de\n  // que arranque el audio, solo se habla la versión final (sin doble voz).\n  const lastSpokenRef = useRef('');\n  useEffect(() => {\n    const text = (phrase ?? pickPhrase(event)).trim();\n    if (!text || text === lastSpokenRef.current) return;\n    const id = setTimeout(() => {\n      lastSpokenRef.current = text;\n      apiRef.current?.speak(text);\n    }, 1800);\n    return () => clearTimeout(id);\n  }, [phrase, event]);\n\n  return (\n    <div\n      style={{\n        width: Math.round(W * scale),\n        height: Math.round(H * scale),\n        position: 'relative',\n        flexShrink: 0,\n        overflow: 'hidden',\n      }}\n      aria-label=\"Host 3D del casino\"\n      role=\"img\"\n    >\n      <div\n        ref={mountRef}\n        style={{\n          position: 'absolute',\n          top: 0,\n          left: 0,\n          transform: `scale(${scale})`,\n          transformOrigin: 'top left',\n        }}\n      />\n    </div>\n  );",
        },
    ]),
    patch(CH, [
        {
            "search": "import { casinoAudio } from '@/lib/casinoAudio';\nimport { CasinoAvatar } from './CasinoAvatar';\nimport type { CasinoSkin } from './skins';",
            "replace": "import { casinoAudio } from '@/lib/casinoAudio';\nimport { CASINO_HOST_SPEC, forgeFromSeed } from '@/components/avatar3d/avatarForge';\nimport { CasinoHost3D } from './CasinoHost3D';\nimport type { CasinoSkin } from './skins';",
        },
        {
            "search": "  const [phrase, setPhrase] = useState<string>(() => pickPhrase('idle'));\n  const [speaking, setSpeaking] = useState(false);\n  const seqRef = useRef(0);\n  const talkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);",
            "replace": "  const [phrase, setPhrase] = useState<string>(() => pickPhrase('idle'));\n  const seqRef = useRef(0);",
        },
        {
            "search": "    // Frase inmediata (fallback siempre visible, UI nunca bloqueada).\n    setPhrase(pickPhrase(event));\n    setSpeaking(true);\n    // Ducking sutil del master mientras el host \"habla\" (sidechain-lite).\n    casinoAudio.duck(0.45, 2400);\n    if (talkTimerRef.current) clearTimeout(talkTimerRef.current);\n    talkTimerRef.current = setTimeout(() => alive() && setSpeaking(false), 2200);",
            "replace": "    // Frase inmediata (fallback siempre visible, UI nunca bloqueada).\n    setPhrase(pickPhrase(event));\n    // Ducking sutil del master mientras el host \"habla\" (sidechain-lite).\n    casinoAudio.duck(0.45, 2400);",
        },
        {
            "search": "        setPhrase(line);\n        setSpeaking(true);\n        if (talkTimerRef.current) clearTimeout(talkTimerRef.current);\n        talkTimerRef.current = setTimeout(() => alive() && setSpeaking(false), 2600);",
            "replace": "        setPhrase(line);",
        },
        {
            "search": "    return () => {\n      if (talkTimerRef.current) clearTimeout(talkTimerRef.current);\n    };\n  }, [event, message, tick, gameName]);",
            "replace": "  }, [event, message, tick, gameName]);",
        },
        {
            "search": "  const avatarId = (skin && AVATAR_BY_SKIN[skin.id]) || HOST_AVATAR;\n  const hostName = AVATAR_META[avatarId]?.name ?? 'Host';",
            "replace": "  const avatarId = (skin && AVATAR_BY_SKIN[skin.id]) || HOST_AVATAR;\n  const hostName = AVATAR_META[avatarId]?.name ?? 'Host';\n  // Spec del host por skin (white-label): cada tema forja su paleta 3D.\n  const hostSpec = skin\n    ? forgeFromSeed(`byebut-casino-${skin.id}`)\n    : CASINO_HOST_SPEC;",
        },
        {
            "search": "      <div className=\"relative h-11 w-11 shrink-0\">\n        <div\n          className={`absolute inset-0 rounded-full blur-md transition-colors duration-500 ${tint.halo}`}\n          style={{ boxShadow: `0 0 18px ${glow}55` }}\n        />\n        <div className=\"relative h-full w-full rounded-full border border-zinc-700 bg-zinc-950/80 p-0.5\">\n          <CasinoAvatar id={avatarId} speaking={speaking} pulse={tick} />\n        </div>\n      </div>",
            "replace": "      <div className=\"relative h-[86px] w-[72px] shrink-0\">\n        <div\n          className={`absolute inset-0 rounded-full blur-md transition-colors duration-500 ${tint.halo}`}\n          style={{ boxShadow: `0 0 18px ${glow}55` }}\n        />\n        <div className=\"absolute bottom-0 left-1/2 -translate-x-1/2\">\n          <CasinoHost3D\n            event={event}\n            tick={tick}\n            phrase={phrase}\n            spec={hostSpec}\n            voiceId=\"bye-energia\"\n            scale={0.45}\n          />\n        </div>\n      </div>",
        },
    ]),
    patch(CP, [
        {
            "search": "import { CasinoHost, type CasinoHostEvent } from './CasinoHost';\nimport { CasinoHost3D } from './CasinoHost3D';",
            "replace": "import { CasinoHost, type CasinoHostEvent } from './CasinoHost';",
        },
        {
            "search": "              {/* Host 3D: mismo rig ByeBut con paleta casino + voz bye-energia. */}\n              <CasinoHost3D\n                event={hostEvent.kind}\n                message={hostEvent.message}\n                tick={hostEvent.n}\n              />\n",
            "replace": "",
        },
    ]),
]

# ─────────────────────────────────────────────────────────────────────
# MISIÓN 2: avatar-mint-v1
# avatarMint.ts (hash canónico + metadata + registro Supabase/local) +
# botón mint en Avatar3D + doc de contrato. La migración SQL la aplico yo.
# ─────────────────────────────────────────────────────────────────────

AVATAR_MINT_TS = '''/**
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

// Fallback sin WebCrypto: FNV-1a 64-bit (ID estable, NO criptográfico).
function fnv1a64Hex(text: string): string {
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < text.length; i++) {
    h ^= BigInt(text.charCodeAt(i));
    h = (h * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return h.toString(16).padStart(16, '0');
}

export async function avatarSpecHash(spec: ForgeSpec): Promise<string> {
  const json = canonicalSpecJson(spec);
  try {
    if (globalThis.crypto?.subtle) {
      const buf = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(json)
      );
      return Array.from(new Uint8Array(buf), (b) =>
        b.toString(16).padStart(2, '0')
      ).join('');
    }
  } catch {
    /* cae al fallback */
  }
  return `fnv64:${fnv1a64Hex(json)}`;
}

const hex = (n: number | undefined) =>
  `#${(n ?? 0).toString(16).padStart(6, '0')}`;

/** Metadata estilo ERC-721 del avatar (image = URI del spec, no render aún). */
export function avatarMetadata(spec: ForgeSpec, specHash: string) {
  const p = spec.rig.palette ?? {};
  return {
    name: `${spec.name} · ByeBut Avatar`,
    description: `Avatar procedural forjado por seed "${spec.seed}". Paleta y voice design deterministas.`,
    image: `byebut://avatar3d/spec/${specHash.slice(0, 16)}`,
    attributes: [
      { trait_type: 'Seed', value: spec.seed },
      { trait_type: 'Name', value: spec.name },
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

/**
 * Registra el mint del avatar. Idempotente por (user_id, spec_hash):
 * mintear dos veces el mismo avatar devuelve el registro existente.
 */
export async function registerAvatarMint(
  spec: ForgeSpec,
  specHash?: string
): Promise<AvatarMintRecord> {
  const hash = specHash ?? (await avatarSpecHash(spec));
  try {
    const supabase = await supabaseClient();
    if (supabase) {
      const {
        data: { session },
      } = await supabase.auth.getSession();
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
          .select('spec_hash,name,status,chain,contract,token_id,created_at')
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
  };
  mints[hash] = rec;
  saveLocalMints(mints);
  return rec;
}

/** Estado actual del mint de un spec_hash (null si nunca se registró). */
export async function getAvatarMint(
  specHash: string
): Promise<AvatarMintRecord | null> {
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
          .select('spec_hash,name,status,chain,contract,token_id,created_at')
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
'''

AVATAR_MINT_DOC = '''# Avatar Mint Contract — ByeBut Avatar Forge

Fecha: 2026-11-24 · Estado: **v1 implementado (registro)**, firma on-chain pendiente.

## Activo

El activo minteable es el **ForgeSpec** (`landing-next/src/components/avatar3d/avatarForge.ts`):
`{ seed, name, rig: { palette }, voiceDesign }`. Determinista: mismo seed → mismo spec → mismo avatar + misma voz.

## spec_hash (ID del mint)

- `canonicalSpecJson(spec)`: JSON con claves ordenadas recursivamente.
- `avatarSpecHash(spec)`: **SHA-256** del JSON canónico (hex 64 chars). Fallback `fnv64:` solo en entornos sin WebCrypto.
- El `spec_hash` es a la vez **ID del activo** y **clave de idempotencia**.

## Metadata (estilo ERC-721)

`avatarMetadata(spec, specHash)` genera:

```json
{
  "name": "<spec.name> · ByeBut Avatar",
  "description": "Avatar procedural forjado por seed ...",
  "image": "byebut://avatar3d/spec/<hash16>",
  "attributes": [Seed, Name, Shell, Accent, Primary, Glow, VoiceDesign]
}
```

`image` es una URI lógica del spec (no hay renderer off-chain todavía); cuando exista el render PNG del avatar, `image` pasa a la URL del asset sin cambiar el resto del contrato.

## Persistencia

- **Con sesión Supabase**: tabla `public.avatar_mints` (migración `20261124000001_avatar_mints.sql`), RLS owner-only, `unique(user_id, spec_hash)`.
- **Sin sesión**: `localStorage['byebut:avatar3d:mints']` — registro local transparente.

## Request / Response

`registerAvatarMint(spec, specHash?)` → `AvatarMintRecord`:

```ts
{ specHash, name, status, chain?, contract?, tokenId?, createdAt }
```

- `status`: `'registered'` (default) → `'minted'` (firma on-chain OK) | `'failed'`.
- Idempotente: re-registrar el mismo `(user, spec)` devuelve el registro existente, nunca duplica.

## Separación forge (gratis) vs mint (pagado/futuro)

- **Forge** (`forgeFromSeed`, botón Dices): preview determinista, gratis, sin registro.
- **Register/mint** (botón Hexágono): crea el registro del activo. Hoy status `registered`; la firma on-chain (`chain`, `contract`, `token_id`) se completa cuando se elija red y contrato — los campos ya existen en schema y record.

## Pendiente para mint real

1. Elegir cadena/contrato autoritativo (ByeBut Chain L1 vs Solana — ya existe infra de ambos).
2. Endpoint server-side `POST /api/v1/avatars/mint` que firme y actualice `status='minted'` + `token_id` (la firma nunca debe ser client-side).
3. Render del avatar a imagen para `metadata.image`.
4. Marketplace/transferencia (secondary sales).
'''

AVATAR3D = "landing-next/src/components/avatar3d/Avatar3D.tsx"

mint_steps = [
    write(
        "landing-next/src/components/avatar3d/avatarMint.ts",
        "Contrato de mint del avatar forge: spec_hash SHA-256 canónico, metadata ERC-721, registro Supabase/local idempotente",
        AVATAR_MINT_TS,
        mode="Create",
    ),
    patch(AVATAR3D, [
        {
            "search": "import {\n  Dices,\n  Hand,\n  MessageCircle,",
            "replace": "import {\n  Dices,\n  Hand,\n  Hexagon,\n  MessageCircle,",
        },
        {
            "search": "import {\n  greetingFor,\n  hydrateAvatarMemory,\n  touchAvatarVisit,\n} from './avatarMemory';",
            "replace": "import {\n  greetingFor,\n  hydrateAvatarMemory,\n  touchAvatarVisit,\n} from './avatarMemory';\nimport { avatarSpecHash, registerAvatarMint } from './avatarMint';",
        },
        {
            "search": "            <Dices size={13} strokeWidth={2.4} />\n          </button>\n          <div style={{ position: 'relative' }}>",
            "replace": "            <Dices size={13} strokeWidth={2.4} />\n          </button>\n          <button\n            type=\"button\"\n            title=\"Sellar avatar (registrar mint)\"\n            aria-label=\"Registrar mint del avatar forjado\"\n            onClick={() => {\n              const spec = loadForgeSpec();\n              const b = bubbleRef.current;\n              if (!spec) {\n                if (b) {\n                  b.textContent = 'Forjá un avatar primero (dados).';\n                  b.classList.add('avatar3d-bubble--show');\n                  setTimeout(\n                    () => b.classList.remove('avatar3d-bubble--show'),\n                    2400\n                  );\n                }\n                return;\n              }\n              void (async () => {\n                const hash = await avatarSpecHash(spec);\n                const rec = await registerAvatarMint(spec, hash);\n                if (b) {\n                  b.textContent =\n                    rec.status === 'registered'\n                      ? `Avatar sellado · ${hash.slice(0, 10)}`\n                      : `Mint: ${rec.status}`;\n                  b.classList.add('avatar3d-bubble--show');\n                  setTimeout(\n                    () => b.classList.remove('avatar3d-bubble--show'),\n                    2600\n                  );\n                }\n              })();\n            }}\n          >\n            <Hexagon size={13} strokeWidth={2.4} />\n          </button>\n          <div style={{ position: 'relative' }}>",
        },
    ]),
    write(
        "docs/AVATAR_MINT_CONTRACT_2026-11-24.md",
        "Contrato de acuñación del avatar forge: spec_hash, metadata, estados, idempotencia",
        AVATAR_MINT_DOC,
        mode="Create",
        task_type="write_docs",
    ),
]

missions = [
    mission(
        "casino-host-3d-final",
        "CasinoAvatar a 3D de verdad: un solo host 3D dentro de CasinoHost (SVG eliminado), frase sincronizada con la burbuja, spec por skin para white-label.",
        "casino avatar 3d host single svg removal skin spec white label tts sync",
        casino_steps,
    ),
    mission(
        "avatar-mint-v1",
        "Contrato de mint del avatar forge: avatarMint.ts (hash canónico + metadata + Supabase/local), botón mint en Avatar3D y doc del contrato.",
        "avatar mint nft contract spec hash canonical metadata supabase idempotent",
        mint_steps,
    ),
]

for m in missions:
    path = os.path.join(OUT, m["name"] + ".json")
    with io.open(path, "w", encoding="utf-8") as f:
        json.dump(m, f, ensure_ascii=False, indent=1)
    print("wrote", path, len(m["steps"]), "steps")
