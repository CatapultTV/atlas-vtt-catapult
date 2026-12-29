import type { App } from 'obsidian';

interface FolderTabState {
  tabs: Array<{ filePath: string }>;
  updateTabFilePath(oldPath: string, newPath: string, displayName: string): void;
}

/** Retargets open scene tabs and the active map path when their folder is renamed. */
export function retargetFolderTabs(
  app: App,
  state: FolderTabState,
  currentMapFilePath: string | null,
  oldPath: string,
  newPath: string,
  updateTabs: boolean,
): string | null {
  const mapMoved = currentMapFilePath === oldPath || currentMapFilePath?.startsWith(`${oldPath}/`) === true;
  const newMapPath = mapMoved && currentMapFilePath ? newPath + currentMapFilePath.slice(oldPath.length) : null;
  if (updateTabs) {
    for (const tab of state.tabs) {
      if (tab.filePath !== oldPath && !tab.filePath.startsWith(`${oldPath}/`)) continue;
      const path = newPath + tab.filePath.slice(oldPath.length);
      const file = app.vault.getFileByPath(path);
      const name = file?.basename ?? path.slice(path.lastIndexOf('/') + 1).replace(/\\.atlasmap$/, '');
      state.updateTabFilePath(tab.filePath, path, name);
    }
  }
  return newMapPath;
}
