import { TFolder, type App } from 'obsidian';
import { showNotice } from './ui/notice';
import { addAtlasStoragePathAliases, setAtlasStoragePath, ATLAS_VTT_DIR } from './services/assetPaths';
import { setLibraryStoragePath } from './services/library/libraryPaths';

const STORAGE_PATH_KEY = 'atlas-vtt:storage-path';
const STORAGE_PATH_HISTORY_KEY = 'atlas-vtt:storage-path-history';

interface StorageState {
  existingInstallation: boolean;
  missingStoragePrompted: boolean;
  waitingForStorage: Promise<string> | null;
  resolveWaitingForStorage: ((path: string) => void) | null;
  cleanupStorageWait: (() => void) | null;
  ensuringStorageRoot: Promise<string> | null;
  workspaceLayoutReady: boolean;
  workspaceLayoutReadyPromise: Promise<void> | null;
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
      resolveWaitingForStorage: null,
      cleanupStorageWait: null,
      ensuringStorageRoot: null,
      workspaceLayoutReady: false,
      workspaceLayoutReadyPromise: null,
    };
    states.set(appInstance, state);
  }
  return state;
}

/** Use the explicitly configured path; never search the vault for another atlas-vtt folder. */
export function resolveAtlasStoragePath(appInstance: App): boolean {
  const state = stateFor(appInstance);
  const remembered: unknown = appInstance.loadLocalStorage?.(STORAGE_PATH_KEY);
  const hasConfiguredPath = typeof remembered === 'string' && remembered.trim().length > 0;
  const selectedPath = hasConfiguredPath ? remembered.trim().replace(/^\/+|\/+$/g, '') : 'atlas-vtt';
  setAtlasStoragePath(selectedPath);
  addAtlasStoragePathAliases(storagePathHistory(appInstance).filter((path) => path !== selectedPath && !appInstance.vault.getFolderByPath(path)));
  rememberStoragePath(appInstance, selectedPath);
  setLibraryStoragePath();
  state.existingInstallation = true;
  state.missingStoragePrompted = false;
  appInstance.saveLocalStorage?.(STORAGE_PATH_KEY, selectedPath);
  return hasConfiguredPath || Boolean(appInstance.vault.getFolderByPath(selectedPath));
}

/** Wait until Obsidian has restored the workspace before inspecting vault storage. */
export function waitForWorkspaceLayout(appInstance: App): Promise<void> {
  const state = stateFor(appInstance);
  if (state.workspaceLayoutReadyPromise) return state.workspaceLayoutReadyPromise;
  if (typeof appInstance.workspace?.onLayoutReady !== 'function') {
    state.workspaceLayoutReady = true;
    state.workspaceLayoutReadyPromise = Promise.resolve();
    return state.workspaceLayoutReadyPromise;
  }
  state.workspaceLayoutReadyPromise = new Promise((resolve) => appInstance.workspace.onLayoutReady(() => {
    state.workspaceLayoutReady = true;
    resolve();
  }));
  return state.workspaceLayoutReadyPromise;
}

/** Store the app instance before storage services start. */
export async function initializeAtlasStorage(appInstance: App): Promise<void> {
  if (app) return;
  app = appInstance;
}

/** Update the shared storage path only after the configured folder exists or was explicitly recreated. */
export function updateAtlasStoragePath(appInstance: App, path: string, renamedFolder?: TFolder): void {
  const folder = renamedFolder ?? appInstance.vault.getFolderByPath(path);
  if (!folder || folder.name !== 'atlas-vtt') throw new Error(`Atlas storage folder does not exist at "${path}"`);
  const state = stateFor(appInstance);
  setAtlasStoragePath(path);
  addAtlasStoragePathAliases(storagePathHistory(appInstance).filter((previous) => previous !== path && !appInstance.vault.getFolderByPath(previous)));
  rememberStoragePath(appInstance, path);
  setLibraryStoragePath();
  state.existingInstallation = true;
  state.missingStoragePrompted = false;
  appInstance.saveLocalStorage?.(STORAGE_PATH_KEY, path);
  state.cleanupStorageWait?.();
  state.cleanupStorageWait = null;
  state.resolveWaitingForStorage?.(path);
  state.resolveWaitingForStorage = null;
  state.waitingForStorage = null;
}

/** Change the configured location from Obsidian's plugin settings. Missing folders require an explicit choice. */
export async function configureAtlasStoragePath(appInstance: App, path: string): Promise<void> {
  const normalized = path.trim().replace(/^\/+|\/+$/g, '');
  if (!normalized || normalized.split('/').at(-1) !== 'atlas-vtt') throw new Error('The storage folder path must end with "atlas-vtt".');
  const folder = appInstance.vault.getFolderByPath(normalized);
  setAtlasStoragePath(normalized);
  const state = stateFor(appInstance);
  state.existingInstallation = true;
  state.missingStoragePrompted = false;
  appInstance.saveLocalStorage?.(STORAGE_PATH_KEY, normalized);
  if (folder) {
    updateAtlasStoragePath(appInstance, normalized);
    return;
  }
  await ensureAtlasStorageRoot(appInstance);
}

/** Creates a new root only after the user explicitly chooses Recreate in the missing-folder prompt. */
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
  // Views and their services can request storage before Obsidian has populated the vault cache.
  // Share the same readiness gate used by plugin startup before treating a missing folder as real.
  await waitForWorkspaceLayout(appInstance);
  const folder = appInstance.vault.getFolderByPath(ATLAS_VTT_DIR);
  if (folder) {
    state.missingStoragePrompted = false;
    return ATLAS_VTT_DIR;
  }
  console.warn('[Atlas storage diagnostic] Configured storage folder was not found.', {
    path: ATLAS_VTT_DIR,
    workspaceLayoutReady: state.workspaceLayoutReady,
    checkedAt: new Date().toISOString(),
    folderCount: appInstance.vault.getAllFolders?.().length,
  });
  await Promise.resolve();
  const folderAfterMicrotask = appInstance.vault.getFolderByPath(ATLAS_VTT_DIR);
  console.warn('[Atlas storage diagnostic] Immediate recheck after microtask.', {
    path: ATLAS_VTT_DIR,
    found: Boolean(folderAfterMicrotask),
    workspaceLayoutReady: state.workspaceLayoutReady,
    checkedAt: new Date().toISOString(),
  });
  if (!state.missingStoragePrompted) {
    state.missingStoragePrompted = true;
    console.warn('[Atlas storage diagnostic] Opening missing-folder prompt.', {
      path: ATLAS_VTT_DIR,
      workspaceLayoutReady: state.workspaceLayoutReady,
      checkedAt: new Date().toISOString(),
    });
    const { askToRecreateAtlasStorage } = await import('./ui/missingAtlasStorageModal');
    const recreate = await askToRecreateAtlasStorage(appInstance, ATLAS_VTT_DIR);
    if (appInstance.vault.getFolderByPath(ATLAS_VTT_DIR)) return ATLAS_VTT_DIR;
    if (recreate && await createStorageFolder(appInstance)) return ATLAS_VTT_DIR;
  }
  return waitForStorageFolder(appInstance, state);
}

async function createStorageFolder(appInstance: App): Promise<boolean> {
  const path = ATLAS_VTT_DIR;
  const otherStorageFolder = (appInstance.vault.getAllFolders?.() ?? []).find((folder) => folder.name === 'atlas-vtt' && folder.path !== path);
  if (otherStorageFolder) {
    showNotice(`An atlas-vtt folder already exists at "${otherStorageFolder.path}". Change the storage path in Atlas VTT's Obsidian settings to use it instead of creating a duplicate.`);
    return false;
  }
  try {
    await appInstance.vault.createFolder(path);
  } catch (error) {
    if (!appInstance.vault.getFolderByPath(path)) throw error;
  }
  updateAtlasStoragePath(appInstance, path);
  return true;
}

function waitForStorageFolder(appInstance: App, state: StorageState): Promise<string> {
  if (state.waitingForStorage) return state.waitingForStorage;
  const existing = appInstance.vault.getFolderByPath(ATLAS_VTT_DIR);
  if (existing?.name === 'atlas-vtt') {
    updateAtlasStoragePath(appInstance, ATLAS_VTT_DIR, existing);
    return Promise.resolve(ATLAS_VTT_DIR);
  }
  state.waitingForStorage = new Promise((resolve) => {
    state.resolveWaitingForStorage = resolve;
    const finish = (file: TFolder): void => {
      if (file.path !== ATLAS_VTT_DIR || file.name !== 'atlas-vtt') return;
      updateAtlasStoragePath(appInstance, file.path, file);
    };
    const renamed = appInstance.vault.on('rename', (file) => { if (file instanceof TFolder) finish(file); });
    const created = appInstance.vault.on('create', (file) => { if (file instanceof TFolder) finish(file); });
    state.cleanupStorageWait = () => {
      appInstance.vault.offref(renamed);
      appInstance.vault.offref(created);
    };
  });
  return state.waitingForStorage;
}

/** Get the app instance for storage operations. */
export function getStorageApp(): App | null {
  return app;
}
