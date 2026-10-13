export const IDE_SIDEBAR_WIDTH = {
  default: 272,
  min: 160,
  max: 480,
  storageKey: 'byebut-ide-sidebar-width',
} as const;

export function normalizeIDESidebarWidth(width: number): number {
  if (!Number.isFinite(width)) return IDE_SIDEBAR_WIDTH.default;
  return Math.round(
    Math.min(IDE_SIDEBAR_WIDTH.max, Math.max(IDE_SIDEBAR_WIDTH.min, width))
  );
}

export function parseIDESidebarWidth(value: string | null): number {
  if (value === null || value.trim() === '') return IDE_SIDEBAR_WIDTH.default;

  const width = Number(value);
  return Number.isFinite(width) ? normalizeIDESidebarWidth(width) : IDE_SIDEBAR_WIDTH.default;
}
