import { t } from '../i18n';

export let ATLAS_VTT_DIR = 'atlas-vtt';
export let COLLECTIONS_DIR = `${ATLAS_VTT_DIR}/collections`;
export let GLOBAL_ASSETS_DIR = `${ATLAS_VTT_DIR}/assets`;
export let THUMBNAIL_DIR = `${GLOBAL_ASSETS_DIR}/thumbnails`;
export let COLLECTION_DATA_DIR = `${ATLAS_VTT_DIR}/.atlas-data`;

let COLLECTIONS_PREFIX = `${COLLECTIONS_DIR}/`;
let atlasStorageMoveInProgress = false;

/** Whether a storage-folder rename is still settling in Obsidian's vault index. */
export function setAtlasStorageMoveInProgress(moving: boolean): void {
  atlasStorageMoveInProgress = moving;
}

/** Whether live map-background updates should wait for the settled folder reload. */
export function isAtlasStorageMoveInProgress(): boolean {
  return atlasStorageMoveInProgress;
}
const previousStorageRoots = new Set<string>();

/** Changes the vault location without changing the folder's contents. */
export function setAtlasStoragePath(path: string): void {
  const normalized = path.replace(/^\/+|\/+$/g, '');
  if (!normalized) throw new Error('Atlas storage path cannot be empty');
  if (normalized !== ATLAS_VTT_DIR) previousStorageRoots.add(ATLAS_VTT_DIR);
  ATLAS_VTT_DIR = normalized;
  COLLECTIONS_DIR = `${normalized}/collections`;
  GLOBAL_ASSETS_DIR = `${normalized}/assets`;
  THUMBNAIL_DIR = `${GLOBAL_ASSETS_DIR}/thumbnails`;
  COLLECTION_DATA_DIR = `${normalized}/.atlas-data`;
  COLLECTIONS_PREFIX = `${COLLECTIONS_DIR}/`;
}

/** Adds earlier storage locations that may still appear in cached library paths. */
export function addAtlasStoragePathAliases(paths: readonly string[]): void {
  for (const path of paths) {
    const normalized = path.replace(/^\/+|\/+$/g, '');
    if (normalized && normalized !== ATLAS_VTT_DIR) previousStorageRoots.add(normalized);
  }
}

/** Remaps a path captured immediately before the storage folder moved. */
export function remapAtlasStoragePath(path: string): string {
  const previousRoot = [...previousStorageRoots]
    .filter((root) => path === root || path.startsWith(root + '/'))
    .sort((a, b) => b.length - a.length)[0];
  return previousRoot ? ATLAS_VTT_DIR + path.slice(previousRoot.length) : path;
}

/** The vault folder of a collection. */
export const collectionFolderPath = (id: string): string => `${COLLECTIONS_DIR}/${id}`;

/** The id of a collection folder (e.g. `atlas-vtt/collections/goblins` → `goblins`), or null for any other path. */
export function collectionIdOfFolder(path: string): string | null {
  path = remapAtlasStoragePath(path);
  const id = path.startsWith(COLLECTIONS_PREFIX) ? path.slice(COLLECTIONS_PREFIX.length) : '';
  return id && !id.includes('/') ? id : null;
}

/** The collection whose folder holds a path, or null. */
export function collectionIdOfPath(path: string | null | undefined): string | null {
  if (!path) return null;
  path = remapAtlasStoragePath(path);
  if (!path.startsWith(COLLECTIONS_PREFIX)) return null;
  const rest = path.slice(COLLECTIONS_PREFIX.length);
  const slash = rest.indexOf('/');
  return slash > 0 ? rest.slice(0, slash) : null;
}

/** Characters Obsidian rejects in file names or that break links to them. */
export const INVALID_NAME_CHARACTERS = /[\\/:*?"<>|#^[\]]/;

/** Why `name` cannot name a collection folder, or null when it can. */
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
