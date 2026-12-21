import { TFolder, type App } from 'obsidian';
import { setAtlasStoragePath } from './services/assetPaths';
import { setLibraryStoragePath } from './services/library/libraryPaths';

// The path is device-local: it must not travel with synced plugin settings.
const STORAGE_PATH_KEY = 'atlas-vtt:storage-path';

// App instance for storage adapter.
let app: App | null = null;

/** Resolve an existing installation before any service can create the default folder. */
export function resolveAtlasStoragePath(appInstance: App): boolean {
  const remembered = appInstance.loadLocalStorage(STORAGE_PATH_KEY);
  const rememberedPath = typeof remembered === 'string' && remembered.length > 0 ? remembered : null;
  const rememberedFolder = rememberedPath ? appInstance.vault.getFolderByPath(rememberedPath) : null;
  const folders = appInstance.vault.getAllLoadedFiles()
    .filter((file): file is TFolder => file instanceof TFolder && file.name === 'atlas-vtt')
    .sort((a, b) => a.path.split('/').length - b.path.split('/').length || a.path.localeCompare(b.path));
  const selectedPath = rememberedFolder?.path ?? folders[0]?.path ?? rememberedPath ?? 'atlas-vtt';

  setAtlasStoragePath(selectedPath);
  setLibraryStoragePath();
  appInstance.saveLocalStorage(STORAGE_PATH_KEY, selectedPath);
  return rememberedPath !== null || folders.length > 0;
}

/** Store the app instance and prepare the path services before their first use. */
export async function initializeAtlasStorage(appInstance: App): Promise<void> {
  if (app) return;
  app = appInstance;
}

/** Update the shared storage path after Obsidian reports a folder move. */
export function updateAtlasStoragePath(appInstance: App, path: string): void {
  setAtlasStoragePath(path);
  setLibraryStoragePath();
  appInstance.saveLocalStorage(STORAGE_PATH_KEY, path);
}

/** Get the app instance for storage operations. */
export function getStorageApp(): App | null {
  return app;
}
