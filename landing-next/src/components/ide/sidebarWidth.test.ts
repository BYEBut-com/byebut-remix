import { describe, expect, it } from 'vitest';
import { IDE_SIDEBAR_WIDTH, normalizeIDESidebarWidth, parseIDESidebarWidth } from './sidebarWidth';

describe('IDE sidebar width preferences', () => {
  it('clamps and rounds user-resized widths', () => {
    expect(normalizeIDESidebarWidth(272.4)).toBe(272);
    expect(normalizeIDESidebarWidth(100)).toBe(IDE_SIDEBAR_WIDTH.min);
    expect(normalizeIDESidebarWidth(900)).toBe(IDE_SIDEBAR_WIDTH.max);
  });

  it('uses a safe default for missing or invalid persisted values', () => {
    expect(parseIDESidebarWidth(null)).toBe(IDE_SIDEBAR_WIDTH.default);
    expect(parseIDESidebarWidth('')).toBe(IDE_SIDEBAR_WIDTH.default);
    expect(parseIDESidebarWidth('NaN')).toBe(IDE_SIDEBAR_WIDTH.default);
  });

  it('normalizes persisted values before applying them', () => {
    expect(parseIDESidebarWidth('350')).toBe(350);
    expect(parseIDESidebarWidth('900')).toBe(IDE_SIDEBAR_WIDTH.max);
  });
});
