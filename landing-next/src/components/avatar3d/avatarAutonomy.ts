/**
 * avatarAutonomy — cuánto puede hacer y decir el Avatar3D sin que el
 * usuario se lo pida (solo aplica a soul='code', el espíritu del repo).
 *
 * Modos (persistidos en localStorage, se leen en vivo por ref — no
 * hace falta recargar la escena 3D para cambiar de modo):
 *
 * - 'quiet'    → no habla ni ejecuta nada por su cuenta. Los emotes
 *                automáticos siguen (vida visual) pero sin glosa.
 * - 'notify'   → solo AVISA: mood crítico y briefing critical. No
 *                ejecuta etapas, no hace small talk.
 * - 'autopilot'→ comportamiento completo: auto-ejecuta etapas seguras
 *                del plan cada ~10min y narra todo.
 *
 * El chat manual y el botón 🔧 funcionan igual en los tres modos:
 * la autonomía nunca bloquea una acción explícita del usuario.
 */

export type AvatarAutonomy = 'quiet' | 'notify' | 'autopilot';

const STORAGE_KEY = 'byebut-avatar3d:autonomy';

export const AUTONOMY_MODES: readonly AvatarAutonomy[] = ['quiet', 'notify', 'autopilot'];

export const AUTONOMY_META: Record<AvatarAutonomy, { label: string; description: string }> = {
  quiet: {
    label: 'Silencioso',
    description: 'No habla ni ejecuta nada por su cuenta. Solo responde cuando le hablás.',
  },
  notify: {
    label: 'Solo avisos',
    description: 'Te avisa solo si algo se pone crítico. No ejecuta etapas ni charla.',
  },
  autopilot: {
    label: 'Autónomo',
    description: 'Trabaja solo: ejecuta etapas seguras del plan y te cuenta cómo va.',
  },
};

export function loadAvatarAutonomy(): AvatarAutonomy {
  if (typeof window === 'undefined') return 'autopilot';
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === 'quiet' || raw === 'notify' || raw === 'autopilot' ? raw : 'autopilot';
  } catch {
    return 'autopilot';
  }
}

export function saveAvatarAutonomy(mode: AvatarAutonomy): void {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* storage lleno/bloqueado — el modo vive solo en memoria */
  }
}

/** ¿Puede ejecutar etapas del plan por su cuenta? Solo autopilot. */
export function mayAutoWork(mode: AvatarAutonomy): boolean {
  return mode === 'autopilot';
}

/**
 * ¿Puede hablar sin que se lo pidan?
 * - quiet    → nunca.
 * - autopilot→ siempre (la política de anti-spam/cooldown vive en el caller).
 * - notify   → solo eventos `critical` (veredicto rojo, briefing critical,
 *              mood que cae a 2). El resto de las transiciones se calla.
 */
export function maySpeakProactive(mode: AvatarAutonomy, opts?: { critical?: boolean }): boolean {
  if (mode === 'quiet') return false;
  if (mode === 'autopilot') return true;
  return opts?.critical === true;
}
