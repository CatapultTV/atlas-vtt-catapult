import { ATLAS_VTT_DIR, COLLECTIONS_DIR, collectionFolderPath, collectionIdOfPath, remapAtlasStoragePath } from '../assetPaths';
import { recordFileIn, recordFilePath } from '../vault-sync/assetFiles';

export { recordFileIn, recordFilePath };

/** Library-wide facts every device shares: the default collection, the vault's publisher id. */
export let LIBRARY_FILE = `${ATLAS_VTT_DIR}/library.json`;

/** Where versions before the hidden cache kept the index. */
export let LEGACY_INDEX_FILE = `${ATLAS_VTT_DIR}/assets-metadata.json`;

/** A collection's own record (name, settings, tags), in its folder so it moves and syncs with it. */
export const COLLECTION_FILE = 'collection.json';

/** What the collection's last import or export installed; the baseline of its next update. */
export const INSTALL_FILE = 'install.json';

/** The collection's library record, resolved against the current storage location. */
export const collectionFilePath = (collectionId: string): string => `${collectionFolderPath(collectionId)}/${COLLECTION_FILE}`;

/** The collection's installed-bundle baseline, resolved against the current storage location. */
export const installFilePath = (collectionId: string): string => `${collectionFolderPath(collectionId)}/${INSTALL_FILE}`;

const RECORD_DIRECTORIES = new Set(['maps', 'scenes', 'encounters', 'players', 'characters', 'statblocks', 'tokens', 'notes']);

/** Updates paths when the storage folder is moved. */
export function setLibraryStoragePath(): void {
  LIBRARY_FILE = `${ATLAS_VTT_DIR}/library.json`;
  LEGACY_INDEX_FILE = `${ATLAS_VTT_DIR}/assets-metadata.json`;
}

/** The path inside the current collection root, or null for a path outside it. */
function relativeLibraryPath(path: string): string | null {
  path = remapAtlasStoragePath(path);
  const prefix = `${COLLECTIONS_DIR}/`;
  return path.startsWith(prefix) ? path.slice(prefix.length) : null;
}

/** The collection whose `collection.json` this is, or null. */
export function collectionOfCollectionFile(path: string): string | null {
  const relative = relativeLibraryPath(path);
  if (!relative) return null;
  const slash = relative.indexOf('/');
  if (slash <= 0 || relative.slice(slash + 1) !== COLLECTION_FILE) return null;
  return relative.slice(0, slash);
}

/** Whether a path may hold an asset record. */
export function isRecordFileCandidate(path: string): boolean {
  const relative = relativeLibraryPath(path);
  if (!relative) return false;
  const parts = relative.split('/');
  const collectionId = parts[0];
  const directory = parts[1];
  const fileParts = parts.slice(2);
  return Boolean(collectionId && directory && RECORD_DIRECTORIES.has(directory) && fileParts.length > 0 && fileParts.join('/').endsWith('.json'));
}

/** Whether a path is a file only Atlas writes for the library itself. */
export function isLibraryOwnFile(path: string): boolean {
  path = remapAtlasStoragePath(path);
  const relative = relativeLibraryPath(path);
  if (!relative) return path === LIBRARY_FILE;
  const parts = relative.split('/');
  return path === LIBRARY_FILE || collectionOfCollectionFile(path) !== null
    || (parts.length === 2 && parts[1] === INSTALL_FILE);
}

/** Whether a path is one of the files the library is read from. */
export function isLibraryFile(path: string): boolean {
  path = remapAtlasStoragePath(path);
  return path === LIBRARY_FILE || collectionOfCollectionFile(path) !== null || isRecordFileCandidate(path);
}

/** The collection a library file belongs to, by the folder it lies in. */
export const collectionOfLibraryFile = (path: string): string | null => collectionIdOfPath(path);
