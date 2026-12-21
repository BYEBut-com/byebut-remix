import type { AvatarAppearance, CameraPreset } from './physics';

export type AritaActionCommand =
  | 'idle'
  | 'walk'
  | 'jump'
  | 'dance'
  | 'climb'
  | 'fall'
  | 'standup'
  | 'balance'
  | 'recover'
  | 'fault'
  | 'restore'
  | 'suite';

export type AritaEmotion = 'neutral' | 'happy' | 'curious' | 'focused' | 'alert';

export interface AritaCommand {
  action?: AritaActionCommand;
  camera?: CameraPreset;
  appearance?: AvatarAppearance;
  emotion?: AritaEmotion;
}

const VALID_ACTIONS = new Set<AritaActionCommand>([
  'idle',
  'walk',
  'jump',
  'dance',
  'climb',
  'fall',
  'standup',
  'balance',
  'recover',
  'fault',
  'restore',
  'suite',
]);

const VALID_CAMERAS = new Set<CameraPreset>(['closeup', 'full', 'xray']);
const VALID_APPEARANCES = new Set<AvatarAppearance>(['human', 'mechanical']);
const VALID_EMOTIONS = new Set<AritaEmotion>(['neutral', 'happy', 'curious', 'focused', 'alert']);

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/** Validates and sanitizes an untrusted command object returned by an LLM or API. */
export function sanitizeAritaCommand(raw: unknown): AritaCommand {
  if (!raw || typeof raw !== 'object') return {};
  const obj = raw as Record<string, unknown>;
  const out: AritaCommand = {};

  if (typeof obj.action === 'string' && VALID_ACTIONS.has(obj.action as AritaActionCommand)) {
    out.action = obj.action as AritaActionCommand;
  }
  if (typeof obj.camera === 'string' && VALID_CAMERAS.has(obj.camera as CameraPreset)) {
    out.camera = obj.camera as CameraPreset;
  }
  if (
    typeof obj.appearance === 'string' &&
    VALID_APPEARANCES.has(obj.appearance as AvatarAppearance)
  ) {
    out.appearance = obj.appearance as AvatarAppearance;
  }
  if (typeof obj.emotion === 'string' && VALID_EMOTIONS.has(obj.emotion as AritaEmotion)) {
    out.emotion = obj.emotion as AritaEmotion;
  }
  return out;
}

export function hasAritaCommand(cmd: AritaCommand): boolean {
  return Boolean(cmd.action || cmd.camera || cmd.appearance);
}

/** Infers subtle facial emotion from Spanish reply text when LLM omits emotion field. */
export function detectEmotionFromText(text: string): AritaEmotion {
  const t = normalizeText(text);
  if (/\b(falla|degradad|alerta|peligro|abort|detenid|error|cuidado)\b/.test(t)) {
    return 'alert';
  }
  if (/\b(genial|perfecto|excelente|listo|claro|encanta|bail|alegre|buenisimo|vamos)\b/.test(t)) {
    return 'happy';
  }
  if (/\b(mira|pregunta|interesante|curios|reales|honesta|como)\b/.test(t)) {
    return 'curious';
  }
  if (/\b(escal|salto|equilibrio|suite|calibr|valid|torque|brier|ece)\b/.test(t)) {
    return 'focused';
  }
  return 'neutral';
}

/** Deterministic Spanish natural-language fallback parser for 3D body, camera, mode, and suite control. */
export function parseAritaCommand(message: string): AritaCommand {
  const t = normalizeText(message);
  if (!t) return {};
  const cmd: AritaCommand = {};

  const isNegated = /\bno\s+(te\s+)?(muevas|bailes|saltes|escales|camines)\b/.test(t);

  if (!isNegated) {
    if (
      /\b(suite|todas las pruebas|prueba completa|estres|benchmark|validacion completa)\b/.test(t)
    ) {
      cmd.action = 'suite';
      cmd.emotion = 'focused';
    } else if (/\b(restaura|recupera|arregla|quita(r)? la falla|volver a normal|sana)\b/.test(t)) {
      cmd.action = 'restore';
      cmd.emotion = 'happy';
    } else if (
      /\b(simula(r)?\s+(una\s+)?falla|provoca(r)?\s+falla|degrada(r)?|health[\s-]?gate.*falla|error de sensor)\b/.test(
        t
      )
    ) {
      cmd.action = 'fault';
      cmd.emotion = 'alert';
    } else if (/\b(baila|bailar|danza|danzar|musica|coreografia)\b/.test(t)) {
      cmd.action = 'dance';
      cmd.emotion = 'happy';
    } else if (/\b(escala|escalar|trepa|trepar|muro|subi(r)?)\b/.test(t)) {
      cmd.action = 'climb';
      cmd.emotion = 'focused';
    } else if (/\b(caete|caer|caida|tira(te|r)? al piso|desploma(te|r)?)\b/.test(t)) {
      cmd.action = 'fall';
      cmd.emotion = 'alert';
    } else if (/\b(levantate|levantar(se)?|ponete de pie|parate|incorporate)\b/.test(t)) {
      cmd.action = 'standup';
      cmd.emotion = 'focused';
    } else if (/\b(recuperacion|recuperate|empujon|empuje|tropiezo|reacciona(r)?)\b/.test(t)) {
      cmd.action = 'recover';
      cmd.emotion = 'focused';
    } else if (/\b(salta|saltar|salto|brinca|brincar|impacto)\b/.test(t)) {
      cmd.action = 'jump';
      cmd.emotion = 'happy';
    } else if (/\b(camina|caminar|marcha|marchar|trota|trotar|corre|correr|anda)\b/.test(t)) {
      cmd.action = 'walk';
      cmd.emotion = 'focused';
    } else if (/\b(equilibrio|sentadilla|agachate|balance|estabilidad|unipodal)\b/.test(t)) {
      cmd.action = 'balance';
      cmd.emotion = 'focused';
    } else if (/\b(frena|detenete|para(r)?|quieta|reposo|descansa|alto)\b/.test(t)) {
      cmd.action = 'idle';
      cmd.emotion = 'neutral';
    }
  }

  if (/\b(rayos?\s*x|esqueleto|sistema nervioso|por dentro|interno|qdd)\b/.test(t)) {
    cmd.camera = 'xray';
  } else if (/\b(primer plano|acerca(te|r)?|zoom|rostro|cara|ojos)\b/.test(t)) {
    cmd.camera = 'closeup';
  } else if (/\b(cuerpo completo|aleja(te|r)?|plano general|entera|vista general)\b/.test(t)) {
    cmd.camera = 'full';
  }

  if (
    /\b(mecanica|mecanico|robot|chasis|metalic[ao]|titanio)\b/.test(t) &&
    !/\b(humana|humano|persona)\b/.test(t)
  ) {
    if (
      /\b(modo|forma|aspecto|hacete|ponete|mostra(me|r)|cambia(r)?|pasa(r)?|quiero ver|ver)\b/.test(
        t
      )
    ) {
      cmd.appearance = 'mechanical';
    }
  } else if (/\b(humana|humano|persona|piel|arisa)\b/.test(t)) {
    if (
      /\b(modo|forma|aspecto|hacete|ponete|mostra(me|r)|cambia(r)?|pasa(r)?|volv[ea]|quiero ver|ver)\b/.test(
        t
      )
    ) {
      cmd.appearance = 'human';
    }
  }

  return cmd;
}

/** Human-readable Spanish summary label for an executed command. */
export function formatAritaCommandLabel(cmd: AritaCommand): string {
  const parts: string[] = [];
  const actionMap: Record<AritaActionCommand, string> = {
    idle: 'Reposo',
    walk: 'Marcha',
    jump: 'Salto',
    dance: 'Bailar',
    climb: 'Escalar',
    fall: 'Caer',
    standup: 'Levantarse',
    balance: 'Equilibrio',
    recover: 'Recuperación',
    fault: 'Falla simulada',
    restore: 'Restaurar',
    suite: 'Suite completa',
  };
  const camMap: Record<CameraPreset, string> = {
    closeup: 'Primer plano',
    full: 'Cuerpo completo',
    xray: 'Rayos X',
  };
  const appMap: Record<AvatarAppearance, string> = {
    human: 'Humana',
    mechanical: 'Mecánica',
  };
  if (cmd.appearance) parts.push(appMap[cmd.appearance]);
  if (cmd.action) parts.push(actionMap[cmd.action]);
  if (cmd.camera) parts.push(camMap[cmd.camera]);
  return parts.join(' · ');
}
