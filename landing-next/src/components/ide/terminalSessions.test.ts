import { describe, expect, it } from 'vitest';
import {
  closeTerminalSession,
  createTerminalSession,
  IDE_TERMINAL_SCROLLBACK_LIMIT,
  updateTerminalInput,
  updateTerminalOutput,
} from './terminalSessions';

describe('IDE terminal sessions', () => {
  it('keeps input and output isolated between terminal tabs', () => {
    const sessions = [createTerminalSession(1), createTerminalSession(2)];
    const withInput = updateTerminalInput(sessions, 1, 'git status');
    const withOutput = updateTerminalOutput(withInput, 1, (output) => [...output, '$ git status']);

    expect(withOutput[0].input).toBe('git status');
    expect(withOutput[0].output).toEqual(['$ git status']);
    expect(withOutput[1]).toEqual(createTerminalSession(2));
  });

  it('bounds terminal scrollback', () => {
    const output = Array.from({ length: IDE_TERMINAL_SCROLLBACK_LIMIT + 3 }, (_, i) => `${i}`);
    const sessions = updateTerminalOutput([createTerminalSession(1)], 1, output);

    expect(sessions[0].output).toHaveLength(IDE_TERMINAL_SCROLLBACK_LIMIT);
    expect(sessions[0].output[0]).toBe('3');
  });

  it('selects a remaining tab when the active terminal closes and keeps one terminal open', () => {
    const sessions = [createTerminalSession(1), createTerminalSession(2), createTerminalSession(3)];
    expect(closeTerminalSession(sessions, 2, 2)).toEqual({
      sessions: [sessions[0], sessions[2]],
      activeId: 1,
    });
    expect(closeTerminalSession([sessions[0]], 1, 1)).toEqual({
      sessions: [sessions[0]],
      activeId: 1,
    });
  });
});
