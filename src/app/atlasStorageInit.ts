import type { App } from 'obsidian';
import { DEFAULT_ATLAS_VTT_DIR, setAtlasStorageRoot } from './services/assetPaths';
import { setLibraryStorageRoot } from './services/library/libraryPaths';
import { setSoundStorageRoot } from './soundLibrary/soundFiles';
import { setTemplateStorageRoot } from './statblocks/library/templatePaths';
import { showNotice } from './ui/notice';
import { t } from './i18n';

const MANUAL_ROOT_KEY = 'atlas-vtt:manual-storage-root';

let app: App | null = null;
let rootPath = DEFAULT_ATLAS_VTT_DIR;
let initialized = false;
let initialization: Promise<boolean> | null = null;
let existingInstallation = false;
let generation = 0;
let cancelStartup: (() => void) | null = null;
let warningNotice: ReturnType<typeof showNotice> | null = null;

function validRootPath(path: string): boolean {
  const normalized = path.replace(/\\/g, '/').replace(/\/$/, '');
  if (!normalized || normalized.startsWith('/')) return false;
  const parts = normalized.split('/');
  return parts.every((part) => part.length > 0 && part !== '.' && part !== '..' && !part.startsWith('.'));
}

function setRootPath(path: string): void {
  rootPath = path;
  setAtlasStorageRoot(path);
  setLibraryStorageRoot(path);
  setSoundStorageRoot(path);
  setTemplateStorageRoot(path);
}

async function hasStorageData(root: string): Promise<boolean> {
  if (!app) return false;
  for (const path of [
    `${root}/library.json`,
    `${root}/assets-metadata.json`,
    `${root}/.atlas-data/assets-metadata.json`,
  ]) {
    const stat = await app.vault.adapter.stat(path);
    if (stat?.type === 'file' && stat.size > 0) return true;
  }
  return false;
}

function parentOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash < 0 ? '' : path.slice(0, slash);
}

function sortStorageRoots(roots: Iterable<string>): string[] {
  return [...new Set(roots)].sort((a, b) => {
    const depthDifference = a.split('/').length - b.split('/').length;
    return depthDifference || a.localeCompare(b);
  });
}

/** Finds library roots by their data files; no separate marker is required. */
async function findStorageCandidates(): Promise<string[]> {
  const currentApp = app;
  if (!currentApp) return [];
  const roots = new Set<string>();

  for (const file of currentApp.vault.getFiles()) {
    if (file.name !== 'library.json' && file.name !== 'assets-metadata.json') continue;
    if (file.stat.size === 0) continue;
    const parent = parentOf(file.path);
    const root = file.name === 'assets-metadata.json' && parent.endsWith('/.atlas-data')
      ? parentOf(parent)
      : parent;
    if (validRootPath(root)) roots.add(root);
  }

  // A visible library file is enough to identify current installations; avoid walking every folder.
  const visibleCandidates = sortStorageRoots(roots);
  if (visibleCandidates.length > 0) return visibleCandidates;

  // Older installations may only have a hidden metadata cache, which Obsidian does not index.
  const atlasFolders = currentApp.vault.getAllFolders().filter((folder) =>
    folder.name === 'atlas-vtt' && validRootPath(folder.path),
  );
  const legacyRoots = await Promise.all(atlasFolders.map(async (folder) => {
    const stat = await currentApp.vault.adapter.stat(`${folder.path}/.atlas-data/assets-metadata.json`);
    return stat?.type === 'file' && stat.size > 0 ? folder.path : null;
  }));
  const legacyCandidates = sortStorageRoots(legacyRoots.filter((root): root is string => root !== null));
  if (legacyCandidates.length > 0) return legacyCandidates;
  return existingInstallation ? [] : sortStorageRoots(atlasFolders.map((folder) => folder.path));
}

function manualRoot(): string | null {
  if (!app) return null;
  try {
    const value: unknown = app.loadLocalStorage(MANUAL_ROOT_KEY);
    return typeof value === 'string' && validRootPath(value) ? value : null;
  } catch {
    return null;
  }
}

function showStorageWarning(message: string): void {
  warningNotice?.hide();
  warningNotice = showNotice(message, 0);
}

/** Performs a full discovery scan and applies the normal folder priority. */
async function discoverStorageRoot(): Promise<string | null> {
  return (await findStorageCandidates())[0] ?? null;
}

/** Uses the current root while it is valid; scans the vault only when that root has gone. */
async function findExistingStorageRoot(): Promise<string | null> {
  const currentApp = app;
  if (!currentApp) return null;
  const manual = manualRoot();
  if (manual && await hasStorageData(manual)) return manual;

  // Most installations still use the default folder; avoid scanning the whole vault in that case.
  if (!initialized && await hasStorageData(DEFAULT_ATLAS_VTT_DIR)) {
    if (manual) currentApp.saveLocalStorage(MANUAL_ROOT_KEY, DEFAULT_ATLAS_VTT_DIR);
    return DEFAULT_ATLAS_VTT_DIR;
  }

  if (initialized) {
    if (await hasStorageData(rootPath)) {
      if (manual && manual !== rootPath) currentApp.saveLocalStorage(MANUAL_ROOT_KEY, rootPath);
      return rootPath;
    }
    if (!existingInstallation && await currentApp.vault.adapter.exists(rootPath)) return rootPath;
  }

  const discoveredRoot = await discoverStorageRoot();
  if (discoveredRoot && manual) currentApp.saveLocalStorage(MANUAL_ROOT_KEY, discoveredRoot);
  return discoveredRoot;
}

async function resolveStorage(currentGeneration: number): Promise<boolean> {
  if (!app) throw new Error('Atlas storage cannot be resolved without an Obsidian app');
  const isCurrent = (): boolean => generation === currentGeneration && app !== null;
  const existingRoot = await findExistingStorageRoot();
  if (!isCurrent()) return false;
  if (existingRoot) {
    setRootPath(existingRoot);
    existingInstallation = await hasStorageData(existingRoot);
    initialized = true;
    return existingInstallation;
  }

  const existed = await app.vault.adapter.exists(DEFAULT_ATLAS_VTT_DIR);
  if (!isCurrent()) return false;
  if (!existed) {
    try {
      await app.vault.createFolder(DEFAULT_ATLAS_VTT_DIR);
    } catch (error) {
      if (!(await app.vault.adapter.exists(DEFAULT_ATLAS_VTT_DIR))) throw error;
    }
    if (!isCurrent()) return false;
  }
  const hasExistingData = existed && await hasStorageData(DEFAULT_ATLAS_VTT_DIR);
  if (!isCurrent()) return false;
  setRootPath(DEFAULT_ATLAS_VTT_DIR);
  existingInstallation = hasExistingData;
  initialized = true;
  return existingInstallation;
}

/** Finds the best existing Atlas folder, or creates the default folder for a first run. */
export function initializeAtlasStorage(appInstance: App): Promise<boolean> {
  if (initialized && app === appInstance) return refreshAtlasStorageLocation().then((found) => {
    if (!found) throw new Error('Atlas storage folder is missing');
    return existingInstallation;
  });
  if (initialization && app === appInstance) return initialization;
  app = appInstance;
  initialized = false;
  const currentGeneration = ++generation;

  initialization = (async () => {
    if (!appInstance.workspace.layoutReady) {
      const layoutReady = new Promise<true>((resolve) => appInstance.workspace.onLayoutReady(() => resolve(true)));
      const cancelled = new Promise<false>((resolve) => { cancelStartup = () => resolve(false); });
      if (!(await Promise.race([layoutReady, cancelled]))) return false;
    }
    if (currentGeneration !== generation || app !== appInstance) return false;
    return resolveStorage(currentGeneration);
  })().catch((error: unknown) => {
    if (currentGeneration === generation) {
      initialization = null;
      showStorageWarning(t('storage.selectionFailed'));
    }
    throw error;
  }).finally(() => { cancelStartup = null; });
  return initialization;
}

/** The resolved vault-relative location used by every Atlas storage path. */
export function getAtlasStorageRoot(): string {
  return rootPath;
}

export function isAtlasStorageInitialized(): boolean {
  return initialized;
}

/** Waits until startup has resolved the Atlas storage location. */
export async function waitForAtlasStorage(): Promise<void> {
  if (initialization) await initialization;
  if (!initialized) throw new Error('Atlas storage location has not been resolved');
}

/** Paths that identify Atlas library data and should trigger a discovery refresh when synced. */
export function isAtlasStorageDataPath(path: string): boolean {
  const name = path.split('/').pop();
  return name === 'library.json' || name === 'assets-metadata.json';
}

/** A manually entered path is an override and must already contain recognisable Atlas data. */
export async function setManualAtlasStorageRoot(path: string): Promise<void> {
  if (!app) throw new Error('Atlas storage has not been initialized');
  const normalized = path.trim().replace(/\\/g, '/').replace(/\/$/, '');
  if (!validRootPath(normalized)) throw new Error('Enter a valid vault-relative folder path');
  if (!(await hasStorageData(normalized))) throw new Error('That folder does not contain recognisable Atlas data');
  setRootPath(normalized);
  app.saveLocalStorage(MANUAL_ROOT_KEY, normalized);
  existingInstallation = true;
  initialized = true;
  warningNotice?.hide();
  warningNotice = null;
}

/** Clears the manual override and returns to automatic discovery. */
export async function useAutomaticAtlasStorage(): Promise<void> {
  if (!app) return;
  app.saveLocalStorage(MANUAL_ROOT_KEY, null);
  const discoveredRoot = await discoverStorageRoot();
  if (!discoveredRoot) {
    initialized = false;
    showStorageWarning(t('storage.missing'));
    throw new Error('No Atlas library could be found in the vault');
  }
  setRootPath(discoveredRoot);
  existingInstallation = existingInstallation || await hasStorageData(discoveredRoot);
  initialized = true;
  warningNotice?.hide();
  warningNotice = null;
}

/** Rechecks the manual path or chooses the highest-priority valid library in the vault. */
export async function refreshAtlasStorageLocation(): Promise<boolean> {
  if (!app) return false;
  const existingRoot = await findExistingStorageRoot();
  if (!existingRoot) {
    // A moved or externally synced installation can be temporarily absent while
    // Obsidian is still applying the folder move. Keep its last known location:
    // clearing initialization here would let a later startup create a new root.
    if (existingInstallation) return false;
    initialized = false;
    showStorageWarning(t('storage.missing'));
    return false;
  }
  setRootPath(existingRoot);
  existingInstallation = existingInstallation || await hasStorageData(existingRoot);
  initialized = true;
  warningNotice?.hide();
  warningNotice = null;
  return true;
}

/** Keeps the resolved path current when Obsidian reports a folder or parent rename. */
export function followAtlasStorageRename(oldPath: string, newPath: string): boolean {
  if (rootPath !== oldPath && !rootPath.startsWith(`${oldPath}/`)) return false;
  const nextRoot = `${newPath}${rootPath.slice(oldPath.length)}`;
  if (!validRootPath(nextRoot)) return false;
  const wasManual = manualRoot() === rootPath;
  setRootPath(nextRoot);
  if (wasManual) app?.saveLocalStorage(MANUAL_ROOT_KEY, nextRoot);
  return true;
}

/** Notifies already-open Atlas interfaces that storage has been re-resolved. */
export function notifyAtlasStorageChanged(): void {
  app?.workspace.trigger('atlas-vtt:refresh-assets');
  app?.workspace.trigger('atlas-vtt:storage-location-changed');
}

/** Cancels any startup continuation when Atlas unloads. */
export function cancelAtlasStorageInitialization(): void {
  generation++;
  cancelStartup?.();
  cancelStartup = null;
  initialization = null;
  initialized = false;
}
