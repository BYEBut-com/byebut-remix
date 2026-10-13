import { describe, expect, it } from 'vitest';
import { filterTreeByQuery, fuzzyMatchScore, parseFavoritePaths } from './ideSearch';

describe('fuzzyMatchScore', () => {
  it('matches ordered characters and favors consecutive matches', () => {
    expect(fuzzyMatchScore('idr', 'IDEDashboard.tsx')).not.toBeNull();
    const consecutiveScore = fuzzyMatchScore('dash', 'Dashboard');
    const separatedScore = fuzzyMatchScore('dash', 'd_a_s_h');
    expect(consecutiveScore).not.toBeNull();
    expect(separatedScore).not.toBeNull();
    if (consecutiveScore === null || separatedScore === null) {
      throw new Error('Expected both fuzzy candidates to match');
    }
    expect(consecutiveScore).toBeGreaterThan(separatedScore);
  });

  it('rejects candidates missing query characters', () => {
    expect(fuzzyMatchScore('xyz', 'IDEDashboard.tsx')).toBeNull();
  });
});

describe('filterTreeByQuery', () => {
  const tree = [
    {
      name: 'src',
      path: 'src',
      type: 'folder' as const,
      children: [
        { name: 'Dashboard.tsx', path: 'src/Dashboard.tsx', type: 'file' as const },
        { name: 'README.md', path: 'src/README.md', type: 'file' as const },
      ],
    },
  ];

  it('retains matching descendants and expands their parent folders', () => {
    expect(filterTreeByQuery(tree, 'dash')).toEqual([
      {
        ...tree[0],
        children: [tree[0].children[0]],
        expanded: true,
      },
    ]);
  });

  it('returns the original tree when the query is empty', () => {
    expect(filterTreeByQuery(tree, '  ')).toBe(tree);
  });
});

describe('parseFavoritePaths', () => {
  it('ignores malformed values and removes invalid or duplicate entries', () => {
    expect(parseFavoritePaths('{')).toEqual([]);
    expect(parseFavoritePaths('["src/a.ts", 4, "src/a.ts", "src/b.ts"]')).toEqual([
      'src/a.ts',
      'src/b.ts',
    ]);
  });
});
