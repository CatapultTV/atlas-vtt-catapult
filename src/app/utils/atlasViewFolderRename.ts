import { TFile } from 'obsidian';
import type { TabMetaStore } from '../stores/tabMetaStore';
import { pathAfterFolderRename } from './pathAfterFolderRename';

interface AtlasViewFolderRenameOptions {
  oldPath: string;
  newPath: string;
  tabMetaStore: TabMetaStore;
  retargetRenamedFolder: () => void;
  currentMapFilePath: string | null;
  setCurrentMapFilePath: (path: string) => void;
  getFileByPath: (path: string) => TFile | null;
  setFile: (file: TFile) => void;
  requestSaveLayout: () => void;
}

/** Retargets scene data, open tabs and the active file after a containing folder moves. */
export function handleAtlasViewFolderRenamed(options: AtlasViewFolderRenameOptions): void {
  const {
    oldPath,
    newPath,
    tabMetaStore,
    retargetRenamedFolder,
    currentMapFilePath,
    setCurrentMapFilePath,
    getFileByPath,
    setFile,
    requestSaveLayout,
  } = options;

  retargetRenamedFolder();

  for (const tab of tabMetaStore.getState().tabs) {
    const nextPath = pathAfterFolderRename(tab.filePath, oldPath, newPath);
    if (nextPath) tabMetaStore.getState().updateTabFilePath(tab.filePath, nextPath, tab.displayName);
  }

  const nextPath = currentMapFilePath
    ? pathAfterFolderRename(currentMapFilePath, oldPath, newPath)
    : null;
  if (nextPath) {
    setCurrentMapFilePath(nextPath);
    // Obsidian may report the folder move before indexing its child files at their new paths.
    // Keep the current FileView file until the replacement TFile is available.
    const renamedFile = getFileByPath(nextPath);
    if (renamedFile instanceof TFile) setFile(renamedFile);
  }

  requestSaveLayout();
}
