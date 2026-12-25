import { TFolder, type App } from 'obsidian';
import { addAtlasStoragePathAliases, setAtlasStoragePath, ATLAS_VTT_DIR } from './services/assetPaths';
import { setLibraryStoragePath } from './services/library/libraryPaths';

const STORAGE_PATH_KEY = 'atlas-vtt:storage-path';
const STORAGE_PATH_HISTORY_KEY = 'atlas-vtt:storage-path-history';

interface StorageState {
  existingInstallation: boolean;
  missingStoragePrompted: boolean;
  waitingForStorage: Promise<string> | null;
  ensuringStorageRoot: Promise<string> | null;
}

const states = new WeakMap<App, StorageState>();
let app: App | null = null;

function storagePathHistory(appInstance: App): string[] {
  const stored: unknown = appInstance.loadLocalStorage?.(STORAGE_PATH_HISTORY_KEY);
  return Array.isArray(stored) ? stored.filter((path): path is string => typeof path === 'string' && path.length > 0) : [];
}

function rememberStoragePath(appInstance: App, path: string): void {
  const history = storagePathHistory(appInstance);
  if (history.includes(path)) return;
  appInstance.saveLocalStorage?.(STORAGE_PATH_HISTORY_KEY, [...history, path]);
}

function stateFor(appInstance: App): StorageState {
  let state = states.get(appInstance);
  if (!state) {
    state = {
      existingInstallation: false,
      missingStoragePrompted: false,
      waitingForStorage: null,
      ensuringStorageRoot: null,
    };
    states.set(appInstance, state);
  }
  return state;
}

/** Resolve an existing installation before any service can create the default folder. */
export function resolveAtlasStoragePath(appInstance: App): boolean {
  const state = stateFor(appInstance);
  const remembered: unknown = appInstance.loadLocalStorage?.(STORAGE_PATH_KEY);
  const rememberedPath = typeof remembered === 'string' && remembered.length > 0 ? remembered : null;
  const rememberedFolder = rememberedPath ? appInstance.vault.getFolderByPath(rememberedPath) : null;
  const folders = (appInstance.vault.getAllFolders?.() ?? [])
    .filter((folder) => folder.name === 'atlas-vtt')
    .sort((a, b) => a.path.split('/').length - b.path.split('/').length || a.path.localeCompare(b.path));
  const selectedPath = rememberedFolder?.path ?? folders[0]?.path ?? rememberedPath ?? 'atlas-vtt';

  setAtlasStoragePath(selectedPath);
  addAtlasStoragePathAliases([...storagePathHistory(appInstance), ...(rememberedPath ? [rememberedPath] : [])]
    .filter((path) => path !== selectedPath && !appInstance.vault.getFolderByPath(path)));
  rememberStoragePath(appInstance, selectedPath);
  setLibraryStoragePath();
  state.existingInstallation = rememberedPath !== null || folders.length > 0;
  state.missingStoragePrompted = false;
  if (state.existingInstallation) appInstance.saveLocalStorage?.(STORAGE_PATH_KEY, selectedPath);
  return state.existingInstallation;
}

/** Store the app instance before storage services start. */
export async function initializeAtlasStorage(appInstance: App): Promise<void> {
  if (app) return;
  app = appInstance;
}

/** Update the shared storage path after Obsidian reports a folder move or creates a new installation. */
export function updateAtlasStoragePath(appInstance: App, path: string): void {
  const state = stateFor(appInstance);
  setAtlasStoragePath(path);
  addAtlasStoragePathAliases(storagePathHistory(appInstance)
    .filter((previous) => previous !== path && !appInstance.vault.getFolderByPath(previous)));
  rememberStoragePath(appInstance, path);
  setLibraryStoragePath();
  state.existingInstallation = true;
  state.missingStoragePrompted = false;
  appInstance.saveLocalStorage?.(STORAGE_PATH_KEY, path);
}

/** Creates a new root for a first installation, or asks before restoring an existing one. */
export function ensureAtlasStorageRoot(appInstance: App): Promise<string> {
  const state = stateFor(appInstance);
  if (state.ensuringStorageRoot) return state.ensuringStorageRoot;

  const operation = ensureAtlasStorageRootOnce(appInstance, state);
  state.ensuringStorageRoot = operation;
  void operation.then(
    () => { if (state.ensuringStorageRoot === operation) state.ensuringStorageRoot = null; },
    () => { if (state.ensuringStorageRoot === operation) state.ensuringStorageRoot = null; },
  );
  return operation;
}

async function ensureAtlasStorageRootOnce(appInstance: App, state: StorageState): Promise<string> {
  if (appInstance.vault.getFolderByPath(ATLAS_VTT_DIR)) {
    state.missingStoragePrompted = false;
    return ATLAS_VTT_DIR;
  }

  if (!state.existingInstallation) {
    await createStorageFolder(appInstance);
    return ATLAS_VTT_DIR;
  }

  if (!state.missingStoragePrompted) {
    state.missingStoragePrompted = true;
    const { askToRecreateAtlasStorage } = await import('./ui/missingAtlasStorageModal');
    const recreate = await askToRecreateAtlasStorage(appInstance, ATLAS_VTT_DIR);
    resolveAtlasStoragePath(appInstance);
    if (appInstance.vault.getFolderByPath(ATLAS_VTT_DIR)) return ATLAS_VTT_DIR;
    if (recreate) {
      await createStorageFolder(appInstance);
      return ATLAS_VTT_DIR;
    }
  }

  return waitForStorageFolder(appInstance, state);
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

function waitForStorageFolder(appInstance: App, state: StorageState): Promise<string> {
  if (state.waitingForStorage) return state.waitingForStorage;
  const found = (appInstance.vault.getAllFolders?.() ?? []).find((folder) => folder.name === 'atlas-vtt');
  if (found) {
    updateAtlasStoragePath(appInstance, found.path);
    return Promise.resolve(found.path);
  }
  state.waitingForStorage = new Promise((resolve) => {
    const finish = (file: TFolder): void => {
      updateAtlasStoragePath(appInstance, file.path);
      appInstance.vault.offref(renamed);
      appInstance.vault.offref(created);
      state.waitingForStorage = null;
      resolve(file.path);
    };
    const check = (file: unknown): void => {
      if (file instanceof TFolder && file.name === 'atlas-vtt') finish(file);
    };
    const renamed = appInstance.vault.on('rename', (file) => check(file));
    const created = appInstance.vault.on('create', check);
  });
  return state.waitingForStorage;
}

/** Get the app instance for storage operations. */
export function getStorageApp(): App | null {
  return app;
}
