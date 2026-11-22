/**
 * Comandos del bot. Devuelve null si el mensaje no es un comando conocido
 * (entonces se trata como texto a verificar).
 */

export type BotCommand = 'start' | 'help' | 'verify';

const COMMAND_RE = /^\/([a-z]+)(?:@\w+)?(?:\s+([\s\S]*))?$/i;

export function parseCommand(text: string): { cmd: BotCommand; args: string } | null {
  const m = text.trim().match(COMMAND_RE);
  if (!m) return null;
  const name = m[1].toLowerCase();
  const map: Record<string, BotCommand> = {
    start: 'start',
    ayuda: 'help',
    help: 'help',
    verificar: 'verify',
    verify: 'verify',
  };
  const cmd = map[name];
  if (!cmd) return null;
  return { cmd, args: (m[2] || '').trim() };
}
