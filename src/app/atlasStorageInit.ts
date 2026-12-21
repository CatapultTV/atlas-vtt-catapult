import { TFolder, type App } from 'obsidian';
import { setAtlasStoragePath, ATLAS_VTT_DIR } from './services/assetPaths';
import { setLibraryStoragePath } from './services/library/libraryPaths';

const STORAGE_PATH_KEY = 'atlas-vtt:storage-path';
let app: App | null = null;
let existingInstallation = false;
let missingStoragePrompted = false;
let waitingForStorage: Promise<string> | null = null;
let ensuringStorageRoot: Promise<string> | null = null;

/** Resolve an existing installation before any service can create the default folder. */
export function resolveAtlasStoragePath(appInstance: App): boolean {
  const remembered: unknown = appInstance.loadLocalStorage?.(STORAGE_PATH_KEY);
  const rememberedPath = typeof remembered === 'string' && remembered.length > 0 ? remembered : null;
  const rememberedFolder = rememberedPath ? appInstance.vault.getFolderByPath(rememberedPath) : null;
  const folders = (appInstance.vault.getAllFolders?.() ?? [])
    .filter((folder) => folder.name === 'atlas-vtt')
    .sort((a, b) => a.path.split('/').length - b.path.split('/').length || a.path.localeCompare(b.path));
  const selectedPath = rememberedFolder?.path ?? folders[0]?.path ?? rememberedPath ?? 'atlas-vtt';

  setAtlasStoragePath(selectedPath);
  setLibraryStoragePath();
  existingInstallation = rememberedPath !== null || folders.length > 0;
  if (existingInstallation) appInstance.saveLocalStorage?.(STORAGE_PATH_KEY, selectedPath);
  return existingInstallation;
}

/** Store the app instance before storage services start. */
export async function initializeAtlasStorage(appInstance: App): Promise<void> {
  if (app) return;
  app = appInstance;
}

/** Update the shared storage path after Obsidian reports a folder move or creates a new installation. */
export function updateAtlasStoragePath(appInstance: App, path: string): void {
  setAtlasStoragePath(path);
  setLibraryStoragePath();
  existingInstallation = true;
  missingStoragePrompted = false;
  appInstance.saveLocalStorage?.(STORAGE_PATH_KEY, path);
}

/** Creates a new root for a first installation, or asks before restoring an existing one. */
export function ensureAtlasStorageRoot(appInstance: App): Promise<string> {
  if (ensuringStorageRoot) return ensuringStorageRoot;

  const operation = ensureAtlasStorageRootOnce(appInstance);
  ensuringStorageRoot = operation;
  void operation.then(
    () => { if (ensuringStorageRoot === operation) ensuringStorageRoot = null; },
    () => { if (ensuringStorageRoot === operation) ensuringStorageRoot = null; },
  );
  return operation;
}

async function ensureAtlasStorageRootOnce(appInstance: App): Promise<string> {
  if (appInstance.vault.getFolderByPath(ATLAS_VTT_DIR)) {
    missingStoragePrompted = false;
    return ATLAS_VTT_DIR;
  }

  if (!existingInstallation) {
    await createStorageFolder(appInstance);
    return ATLAS_VTT_DIR;
  }

  if (!missingStoragePrompted) {
    missingStoragePrompted = true;
    const { askToRecreateAtlasStorage } = await import('./ui/missingAtlasStorageModal');
    const recreate = await askToRecreateAtlasStorage(appInstance, ATLAS_VTT_DIR);
    resolveAtlasStoragePath(appInstance);
    if (appInstance.vault.getFolderByPath(ATLAS_VTT_DIR)) return ATLAS_VTT_DIR;
    if (recreate) {
      await createStorageFolder(appInstance);
      return ATLAS_VTT_DIR;
    }
  }

  return waitForStorageFolder(appInstance);
}

async function createStorageFolder(appInstance: App): Promise<void> {
  const path = ATLAS_VTT_DIR;
  try {
    await appInstance.vault.createFolder(path);
  } catch (error) {
    if (!appInstance.vault.getFolderByPath(path)) throw error;
  }
  updateAtlasStoragePath(appInstance, path);
}

function waitForStorageFolder(appInstance: App): Promise<string> {
  if (waitingForStorage) return waitingForStorage;
  const found = appInstance.vault.getAllFolders().find((folder) => folder.name === 'atlas-vtt');
  if (found) {
    updateAtlasStoragePath(appInstance, found.path);
    return Promise.resolve(found.path);
  }
  waitingForStorage = new Promise((resolve) => {
    const finish = (file: TFolder): void => {
      updateAtlasStoragePath(appInstance, file.path);
      appInstance.vault.offref(renamed);
      appInstance.vault.offref(created);
      waitingForStorage = null;
      resolve(file.path);
    };
    const check = (file: unknown): void => {
      if (file instanceof TFolder && file.name === 'atlas-vtt') finish(file);
    };
    const renamed = appInstance.vault.on('rename', (file) => check(file));
    const created = appInstance.vault.on('create', check);
  });
  return waitingForStorage;
}

/** Get the app instance for storage operations. */
export function getStorageApp(): App | null {
  return app;
}
