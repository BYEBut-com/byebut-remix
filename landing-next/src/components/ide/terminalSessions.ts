export interface IDETerminalSession {
  id: number;
  name: string;
  input: string;
  output: string[];
}

export const IDE_TERMINAL_SCROLLBACK_LIMIT = 2000;

export function createTerminalSession(id: number): IDETerminalSession {
  return { id, name: `Terminal ${id}`, input: '', output: [] };
}

export function updateTerminalOutput(
  sessions: IDETerminalSession[],
  id: number,
  update: string[] | ((output: string[]) => string[])
): IDETerminalSession[] {
  return sessions.map((session) => {
    if (session.id !== id) return session;
    const output = typeof update === 'function' ? update(session.output) : update;
    return { ...session, output: output.slice(-IDE_TERMINAL_SCROLLBACK_LIMIT) };
  });
}

export function updateTerminalInput(
  sessions: IDETerminalSession[],
  id: number,
  input: string
): IDETerminalSession[] {
  return sessions.map((session) => (session.id === id ? { ...session, input } : session));
}

export function closeTerminalSession(
  sessions: IDETerminalSession[],
  activeId: number,
  closingId: number
): { sessions: IDETerminalSession[]; activeId: number } {
  if (sessions.length <= 1) return { sessions, activeId };

  const closingIndex = sessions.findIndex((session) => session.id === closingId);
  const remaining = sessions.filter((session) => session.id !== closingId);
  if (remaining.length === sessions.length) return { sessions, activeId };

  if (activeId !== closingId) return { sessions: remaining, activeId };
  return {
    sessions: remaining,
    activeId: remaining[Math.max(0, closingIndex - 1)]?.id ?? remaining[0].id,
  };
}
