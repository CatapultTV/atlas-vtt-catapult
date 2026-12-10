import type { App } from 'obsidian';
import { DEFAULT_ATLAS_VTT_DIR, setAtlasStorageRoot } from './services/assetPaths';
import { setLibraryStorageRoot } from './services/library/libraryPaths';
import { setSoundStorageRoot } from './soundLibrary/soundFiles';
import { setTemplateStorageRoot } from './statblocks/library/templatePaths';
import { showNotice } from './ui/notice';

/** A visible marker travels with the library and is included by vault sync tools. */
const STORAGE_MARKER = 'atlas-vtt-storage.json';

interface StorageMarker {
  format: 'atlas-vtt-storage';
  version: 1;
}

interface StorageCandidate {
  root: string;
}

let app: App | null = null;
let rootPath = DEFAULT_ATLAS_VTT_DIR;
let initialized = false;
let initialization: Promise<void> | null = null;
let warningShown = false;
// Only a genuinely new installation may create the default folder before its marker exists.
let mayCreateInitialStorage = false;

function validRootPath(path: string): boolean {
  const parts = path.replace(/\\/g, '/').split('/');
  return parts.length > 0 &&
    parts.every((part) => part.length > 0 && part !== '.' && part !== '..' && !part.startsWith('.'));
}

function setRootPath(path: string): void {
  rootPath = path;
  setAtlasStorageRoot(path);
  setLibraryStorageRoot(path);
  setSoundStorageRoot(path);
  setTemplateStorageRoot(path);
}

async function readMarker(path: string): Promise<StorageMarker | null> {
  if (!app) return null;
  try {
    const parsed: unknown = JSON.parse(await app.vault.adapter.read(path));
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'format' in parsed &&
      parsed.format === 'atlas-vtt-storage' &&
      'version' in parsed &&
      parsed.version === 1
    ) return parsed as StorageMarker;
  } catch {
    // A partial or unreadable marker is not evidence of a valid Atlas library.
  }
  return null;
}

async function findStorageCandidates(): Promise<StorageCandidate[]> {
  if (!app) return [];
  const visibleMarkers = app.vault.getFiles()
    .filter((file) => file.name === STORAGE_MARKER)
    .map((file) => file.path);
  const markerPaths = [...visibleMarkers];

  // The Vault API omits dot folders. Only when it found no visible marker do
  // we walk the adapter listing to recognise a library moved into one.
  if (markerPaths.length === 0) {
    const visited = new Set<string>();
    const visit = async (folder: string): Promise<void> => {
      if (visited.has(folder)) return;
      visited.add(folder);
      const listing = await app!.vault.adapter.list(folder);
      markerPaths.push(...listing.files.filter((path) => path === STORAGE_MARKER || path.endsWith(`/${STORAGE_MARKER}`)));
      for (const child of listing.folders) await visit(child);
    };
    await visit('');
  }

  const candidates: StorageCandidate[] = [];
  for (const path of markerPaths) {
    const root = path.slice(0, -(STORAGE_MARKER.length + 1));
    const marker = await readMarker(path);
    if (!marker) {
      showStorageWarning(`Atlas found an unreadable storage marker at ${path}. Its files have been left untouched.`);
      throw new Error(`Unreadable Atlas storage marker: ${path}`);
    }
    if (!validRootPath(root)) {
      showStorageWarning('Atlas storage must be inside a visible folder in your vault, not inside a hidden folder. Its contents have been left untouched.');
      throw new Error('Atlas storage is inside a hidden folder');
    }
    candidates.push({ root });
  }
  return candidates;
}

function showStorageWarning(message: string): void {
  if (warningShown) return;
  warningShown = true;
  showNotice(message, 0);
}

/**
 * Resolves the installation from its visible marker. Multiple marked folders
 * are treated as ambiguous rather than choosing one and risking the wrong library.
 */
export function initializeAtlasStorage(appInstance: App): Promise<void> {
  if (initialized && app === appInstance) {
    return refreshAtlasStorageLocation().then((found) => {
      if (!found) throw new Error('Atlas storage folder is missing');
    });
  }
  if (initialization && app === appInstance) return initialization;
  mayCreateInitialStorage = false;
  app = appInstance;

  initialization = (async () => {
    if (!app!.workspace.layoutReady) {
      await new Promise<void>((resolve) => app!.workspace.onLayoutReady(resolve));
    }

    const candidates = await findStorageCandidates();
    const selected = candidates.length === 1 ? candidates[0] : undefined;
    if (candidates.length > 1) {
      showStorageWarning('Atlas found more than one storage marker and cannot tell which folder contains your library. No new library has been created.');
      throw new Error('Multiple Atlas storage folders were found');
    }

    if (selected) {
      setRootPath(selected.root);
    } else {
      const defaultExists = await app!.vault.adapter.exists(DEFAULT_ATLAS_VTT_DIR);
      setRootPath(DEFAULT_ATLAS_VTT_DIR);
      if (defaultExists) await ensureAtlasStorageMarker();
      else mayCreateInitialStorage = true;
    }

    initialized = true;
  })().catch((error: unknown) => {
    initialization = null;
    throw error;
  });
  return initialization;
}

/** Waits for the startup resolver, including its vault-ready scan. */
export async function waitForAtlasStorage(): Promise<void> {
  if (initialization) await initialization;
  if (!initialized) throw new Error('Atlas storage location has not been resolved');
}

/** The resolved vault-relative location used by every Atlas storage path. */
export function getAtlasStorageRoot(): string {
  return rootPath;
}

/** Whether startup has safely resolved the current storage location. */
export function isAtlasStorageInitialized(): boolean {
  return initialized;
}

/** Writes a marker for a new installation or an existing pre-marker installation. */
export async function ensureAtlasStorageMarker(): Promise<void> {
  if (!app) throw new Error('Atlas storage has not been initialized');
  const markerPath = `${rootPath}/${STORAGE_MARKER}`;
  if (await app.vault.adapter.exists(markerPath)) {
    const marker = await readMarker(markerPath);
    if (!marker) throw new Error('Atlas storage marker is unreadable');
    mayCreateInitialStorage = false;
    return;
  }

  const marker: StorageMarker = { format: 'atlas-vtt-storage', version: 1 };
  await app.vault.create(markerPath, JSON.stringify(marker, null, 2));
  mayCreateInitialStorage = false;
  setRootPath(rootPath);
}

/**
 * An external file-manager move is delivered as deletes and creates rather than
 * a rename event. Recover only when the current root has actually disappeared.
 */
export async function refreshAtlasStorageLocation(): Promise<boolean> {
  if (!app) return false;
  if (await app.vault.adapter.exists(rootPath)) return true;

  const candidates = await findStorageCandidates();
  if (candidates.length === 1) {
    setRootPath(candidates[0].root);
    mayCreateInitialStorage = false;
    return true;
  }
  if (candidates.length === 0 && mayCreateInitialStorage && rootPath === DEFAULT_ATLAS_VTT_DIR) return true;
  if (candidates.length > 1) {
    showStorageWarning('Atlas found more than one storage marker and cannot tell which folder contains your library. Its files have been left untouched.');
    return false;
  }

  showStorageWarning('Atlas cannot currently find its storage folder. Its library has not been reset or recreated.');
  return false;
}

/** Whether this path names the marker that identifies Atlas storage. */
export function isAtlasStorageMarkerPath(path: string): boolean {
  return path.split('/').pop() === STORAGE_MARKER;
}

/** Updates the root when Obsidian renames the Atlas folder or one of its parents. */
export function followAtlasStorageRename(oldPath: string, newPath: string): boolean {
  if (rootPath !== oldPath && !rootPath.startsWith(`${oldPath}/`)) return false;
  const nextRoot = `${newPath}${rootPath.slice(oldPath.length)}`;
  if (!validRootPath(nextRoot)) {
    showStorageWarning('Atlas storage cannot be moved inside a hidden folder. Move it to a visible folder in your vault; its contents have been left untouched.');
    return false;
  }
  setRootPath(nextRoot);
  mayCreateInitialStorage = false;
  return true;
}
