/**
 * avatarMemory — memoria del Avatar3D.
 *
 * v1 local: localStorage `byebut:avatar3d:memory` (nombre detectado,
 * visitas, últimos turnos). v2: si hay sesión Supabase, la memoria se
 * sincroniza con `public.avatar_memories` (RLS owner-only) → multi-device.
 * Sin sesión → sigue siendo local, transparente.
 */

const KEY = 'byebut:avatar3d:memory';
const MAX_TURNS = 12;
const MAX_TURN_CHARS = 280;

export interface AvatarTurn {
  role: 'user' | 'assistant';
  content: string;
  ts: number;
}

export interface AvatarMemory {
  name?: string;
  visits: number;
  firstSeen: string;
  lastSeen: string;
  turns: AvatarTurn[];
  /** Ánimo persistente del avatar (-2..+2). Lo gestiona avatarMood.ts. */
  mood?: number;
  moodUpdatedAt?: string;
}

const EMPTY: AvatarMemory = { visits: 0, firstSeen: '', lastSeen: '', turns: [] };

export function loadAvatarMemory(): AvatarMemory {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    const parsed = JSON.parse(raw) as Partial<AvatarMemory>;
    return {
      name: typeof parsed.name === 'string' ? parsed.name : undefined,
      visits: typeof parsed.visits === 'number' ? parsed.visits : 0,
      firstSeen: typeof parsed.firstSeen === 'string' ? parsed.firstSeen : '',
      lastSeen: typeof parsed.lastSeen === 'string' ? parsed.lastSeen : '',
      turns: Array.isArray(parsed.turns) ? parsed.turns.slice(-MAX_TURNS) : [],
      mood: typeof parsed.mood === 'number' ? parsed.mood : undefined,
      moodUpdatedAt: typeof parsed.moodUpdatedAt === 'string' ? parsed.moodUpdatedAt : undefined,
    };
  } catch {
    return { ...EMPTY };
  }
}

export function saveAvatarMemory(mem: AvatarMemory): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(mem));
  } catch {
    /* storage lleno o bloqueado: la memoria es best-effort */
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

/** Sube la memoria local a Supabase si hay sesión. Fire-and-forget. */
export async function syncAvatarMemory(): Promise<void> {
  try {
    const supabase = await supabaseClient();
    if (!supabase) return;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) return;
    await supabase.from('avatar_memories').upsert({
      user_id: uid,
      data: loadAvatarMemory(),
      updated_at: new Date().toISOString(),
    });
  } catch {
    /* offline / tabla inexistente / sin permiso: silencioso */
  }
}

/**
 * Baja la memoria remota y la adopta si es más rica que la local.
 * Devuelve la memoria efectiva (local si no hay sesión o falló).
 */
export async function hydrateAvatarMemory(): Promise<AvatarMemory> {
  const local = loadAvatarMemory();
  try {
    const supabase = await supabaseClient();
    if (!supabase) return local;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    const uid = session?.user?.id;
    if (!uid) return local;
    const { data } = await supabase
      .from('avatar_memories')
      .select('data')
      .eq('user_id', uid)
      .maybeSingle();
    const remote = (data?.data ?? null) as Partial<AvatarMemory> | null;
    if (!remote || typeof remote !== 'object') return local;
    const merged: AvatarMemory = {
      name: remote.name ?? local.name,
      visits: Math.max(remote.visits ?? 0, local.visits),
      firstSeen: remote.firstSeen || local.firstSeen,
      lastSeen: remote.lastSeen || local.lastSeen,
      turns: Array.isArray(remote.turns) ? remote.turns.slice(-MAX_TURNS) : local.turns,
      mood: typeof remote.mood === 'number' ? remote.mood : local.mood,
      moodUpdatedAt:
        typeof remote.moodUpdatedAt === 'string' ? remote.moodUpdatedAt : local.moodUpdatedAt,
    };
    saveAvatarMemory(merged);
    return merged;
  } catch {
    return local;
  }
}

/** Llamar una vez por montaje del avatar: cuenta la visita y sella lastSeen. */
export function touchAvatarVisit(): AvatarMemory {
  const mem = loadAvatarMemory();
  const now = new Date().toISOString();
  mem.visits += 1;
  if (!mem.firstSeen) mem.firstSeen = now;
  mem.lastSeen = now;
  saveAvatarMemory(mem);
  void syncAvatarMemory();
  return mem;
}

export function rememberTurn(userText: string, assistantText: string): void {
  const mem = loadAvatarMemory();
  const now = Date.now();
  mem.turns.push(
    { role: 'user', content: userText.slice(0, MAX_TURN_CHARS), ts: now },
    { role: 'assistant', content: assistantText.slice(0, MAX_TURN_CHARS), ts: now }
  );
  if (mem.turns.length > MAX_TURNS) {
    mem.turns = mem.turns.slice(-MAX_TURNS);
  }
  saveAvatarMemory(mem);
  void syncAvatarMemory();
}

/** "me llamo X" / "soy X" / "mi nombre es X" → nombre capitalizado. */
export function detectUserName(text: string): string | null {
  const m = /(?:me llamo|mi nombre es|soy)\s+([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{2,20})/i.exec(text);
  if (!m) return null;
  const name = m[1];
  return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
}

/** Contexto para el system prompt del LLM. Vacío si no hay memoria útil. */
export function memoryContext(mem: AvatarMemory): string {
  const parts: string[] = [];
  if (mem.name) parts.push(`El usuario se llama ${mem.name}.`);
  if (mem.visits > 1) parts.push(`Es la visita número ${mem.visits}.`);
  const recent = mem.turns.slice(-6);
  if (recent.length > 0) {
    parts.push('Conversación reciente:');
    for (const t of recent) {
      parts.push(`- ${t.role === 'user' ? 'usuario' : 'vos'}: ${t.content}`);
    }
  }
  return parts.length ? `\nMemoria del usuario:\n${parts.join('\n')}` : '';
}

/** Saludo personalizado si ya conocemos el nombre. Null = sin saludo. */
export function greetingFor(mem: AvatarMemory): string | null {
  if (!mem.name || mem.visits < 2) return null;
  return `¡Hola de nuevo, ${mem.name}! ¿Cómo estás?`;
}
