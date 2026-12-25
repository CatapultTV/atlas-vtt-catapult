import type { App } from 'obsidian';

interface FolderTabState {
  tabs: Array<{ filePath: string }>;
  updateTabFilePath(oldPath: string, newPath: string, displayName: string): void;
}

/** Retargets open scene tabs when their containing folder is renamed. */
export function updateFolderTabPaths(app: App, state: FolderTabState, oldPath: string, newPath: string): void {
  for (const tab of state.tabs) {
    if (tab.filePath !== oldPath && !tab.filePath.startsWith(`${oldPath}/`)) continue;
    const path = newPath + tab.filePath.slice(oldPath.length);
    const file = app.vault.getFileByPath(path);
    const name = file?.basename ?? path.slice(path.lastIndexOf('/') + 1).replace(/\\.atlasmap$/, '');
    state.updateTabFilePath(tab.filePath, path, name);
  }
}
