import { t } from '../i18n';
export let ATLAS_VTT_DIR = 'atlas-vtt';
export let COLLECTIONS_DIR = `${ATLAS_VTT_DIR}/collections`;
export let GLOBAL_ASSETS_DIR = `${ATLAS_VTT_DIR}/assets`;

const storagePathListeners = new Set<(path: string) => void>();
let storagePathRevision = 0;
let storageRecoveryPaused = false;

/** Storage writers must stop while Atlas is locating a folder that has moved. */
export function isAtlasStorageRecoveryPaused(): boolean {
  return storageRecoveryPaused;
}

/** Pauses or resumes storage writers as one recovery operation. */
export function setAtlasStorageRecoveryPaused(paused: boolean): void {
  storageRecoveryPaused = paused;
}

/** Changes whenever Atlas' storage root changes, invalidating work started against the previous path. */
export function getAtlasStorageRevision(): number {
  return storagePathRevision;
}

/** Changes the one root every Atlas-owned vault path is built from. */
export function setAtlasStoragePath(path: string): void {
  const normalized = path.replace(/^\/+|\/+$/g, '');
  if (!normalized || normalized.split('/').at(-1) !== 'atlas-vtt' || normalized === ATLAS_VTT_DIR) return;
  ATLAS_VTT_DIR = normalized;
  storagePathRevision += 1;
  COLLECTIONS_DIR = `${ATLAS_VTT_DIR}/collections`;
  GLOBAL_ASSETS_DIR = `${ATLAS_VTT_DIR}/assets`;
  for (const listener of [...storagePathListeners]) listener(ATLAS_VTT_DIR);
}

/** Keeps paths derived from the storage root current when the folder moves. */
export function onAtlasStoragePathChange(listener: (path: string) => void): () => void {
  storagePathListeners.add(listener);
  return () => storagePathListeners.delete(listener);
}

/** The vault folder of a collection. */
export const collectionFolderPath = (id: string): string => `${COLLECTIONS_DIR}/${id}`;

/** The id of a collection folder (`atlas-vtt/collections/goblins` → `goblins`), or null for any other path. */
export function collectionIdOfFolder(path: string): string | null {
  const prefix = `${COLLECTIONS_DIR}/`;
  const id = path.startsWith(prefix) ? path.slice(prefix.length) : '';
  return id && !id.includes('/') ? id : null;
}

/** The collection whose folder holds `path` (`atlas-vtt/collections/goblins/tokens/a.webp` → `goblins`), or null. */
export function collectionIdOfPath(path: string | null | undefined): string | null {
  const prefix = `${COLLECTIONS_DIR}/`;
  if (!path?.startsWith(prefix)) return null;
  const rest = path.slice(prefix.length);
  const slash = rest.indexOf('/');
  return slash > 0 ? rest.slice(0, slash) : null;
}

/** Characters Obsidian rejects in file names or that break links to them. */
export const INVALID_NAME_CHARACTERS = /[\\/:*?"<>|#^[\]]/;

/**
 * Why `name` cannot name a collection folder, or null when it can. A
 * collection's folder carries its name, so the name must be a valid folder name.
 */
export function collectionNameProblem(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return t('names.enter');
  if (INVALID_NAME_CHARACTERS.test(trimmed)) return t('names.invalidCollection');
  if (trimmed.startsWith('.')) return t('names.collectionDot');
  return null;
}

/** `name` as a folder name: characters a folder cannot carry become `-`, a leading dot goes. */
export function collectionFolderName(name: string): string {
  return name.trim().replace(new RegExp(INVALID_NAME_CHARACTERS.source, 'g'), '-').replace(/^\.+/, '').trim() || 'Collection';
}
