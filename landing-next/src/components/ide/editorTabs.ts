export interface IDEFileTab {
  path: string;
  name: string;
}

export function reorderEditorTabs(
  tabs: IDEFileTab[],
  draggedPath: string,
  targetPath: string
): IDEFileTab[] {
  const sourceIndex = tabs.findIndex((tab) => tab.path === draggedPath);
  const targetIndex = tabs.findIndex((tab) => tab.path === targetPath);
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return tabs;

  const reordered = [...tabs];
  const [draggedTab] = reordered.splice(sourceIndex, 1);
  reordered.splice(targetIndex, 0, draggedTab);
  return reordered;
}
