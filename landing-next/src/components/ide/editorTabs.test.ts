import { describe, expect, it } from 'vitest';
import { reorderEditorTabs } from './editorTabs';

describe('reorderEditorTabs', () => {
  const tabs = [
    { path: 'src/one.ts', name: 'one.ts' },
    { path: 'src/two.ts', name: 'two.ts' },
    { path: 'src/three.ts', name: 'three.ts' },
  ];

  it('moves the dragged tab to the target position without changing tab data', () => {
    expect(reorderEditorTabs(tabs, 'src/three.ts', 'src/one.ts')).toEqual([
      tabs[2],
      tabs[0],
      tabs[1],
    ]);
  });

  it('leaves the tabs unchanged for missing or identical paths', () => {
    expect(reorderEditorTabs(tabs, 'missing.ts', 'src/one.ts')).toBe(tabs);
    expect(reorderEditorTabs(tabs, 'src/one.ts', 'src/one.ts')).toBe(tabs);
  });
});
