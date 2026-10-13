export interface SearchableTreeNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children?: SearchableTreeNode[];
  expanded?: boolean;
}

export function fuzzyMatchScore(query: string, candidate: string): number | null {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return 0;

  const normalizedCandidate = candidate.toLowerCase();
  let queryIndex = 0;
  let score = 0;
  let previousMatch = -2;

  for (let index = 0; index < normalizedCandidate.length; index += 1) {
    if (normalizedCandidate[index] !== normalizedQuery[queryIndex]) continue;

    score += index === previousMatch + 1 ? 6 : 1;
    if (index === 0 || '/\\-_. '.includes(normalizedCandidate[index - 1])) score += 2;
    previousMatch = index;
    queryIndex += 1;
    if (queryIndex === normalizedQuery.length) return score - normalizedCandidate.length * 0.01;
  }

  return null;
}

export function filterTreeByQuery<T extends SearchableTreeNode>(
  nodes: T[],
  query: string
): T[] {
  const normalizedQuery = query.trim();
  if (!normalizedQuery) return nodes;

  return nodes.flatMap((node) => {
    const matches = fuzzyMatchScore(normalizedQuery, node.path) !== null;
    const children = node.children
      ? matches
        ? node.children
        : filterTreeByQuery(node.children as T[], normalizedQuery)
      : [];
    if (!matches && children.length === 0) return [];

    return [
      {
        ...node,
        children: node.children ? children : undefined,
        expanded: node.type === 'folder' && children.length > 0 ? true : node.expanded,
      },
    ];
  });
}

export function parseFavoritePaths(value: string | null): string[] {
  if (!value) return [];

  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((path): path is string => typeof path === 'string'))].slice(
      0,
      100
    );
  } catch {
    return [];
  }
}
