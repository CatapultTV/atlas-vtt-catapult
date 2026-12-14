import { ATLAS_VTT_DIR, COLLECTIONS_DIR, collectionFolderPath, collectionIdOfPath, onAtlasStoragePathChange } from '../assetPaths';
import { recordFilePath } from '../vault-sync/assetFiles';

export { recordFilePath };

/** Library-wide facts every device shares: the default collection and the vault's publisher id. */
export let LIBRARY_FILE = `${ATLAS_VTT_DIR}/library.json`;
/** Legacy visible index, read only before the library files have been written. */
export let LEGACY_INDEX_FILE = `${ATLAS_VTT_DIR}/assets-metadata.json`;

onAtlasStoragePathChange((path) => {
  LIBRARY_FILE = `${path}/library.json`;
  LEGACY_INDEX_FILE = `${path}/assets-metadata.json`;
});

export const COLLECTION_FILE = 'collection.json';
export const INSTALL_FILE = 'install.json';

export const collectionFilePath = (collectionId: string): string => `${collectionFolderPath(collectionId)}/${COLLECTION_FILE}`;
export const installFilePath = (collectionId: string): string => `${collectionFolderPath(collectionId)}/${INSTALL_FILE}`;

/** The collection whose collection.json this is, or null. */
export function collectionOfCollectionFile(path: string): string | null {
  const prefix = `${COLLECTIONS_DIR}/`;
  if (!path.startsWith(prefix)) return null;
  const parts = path.slice(prefix.length).split('/');
  return parts.length === 2 && parts[0] && parts[1] === COLLECTION_FILE ? parts[0] : null;
}

/** Folders whose JSON files can hold asset records; snapshots, loot history and collection records do not. */
export const isRecordFileCandidate = (path: string): boolean => {
  const prefix = `${COLLECTIONS_DIR}/`;
  if (!path.startsWith(prefix)) return false;
  const parts = path.slice(prefix.length).split('/');
  return parts.length >= 3
    && ['maps', 'scenes', 'encounters', 'players', 'characters', 'statblocks', 'tokens', 'notes'].includes(parts[1] ?? '')
    && (parts.at(-1)?.endsWith('.json') ?? false);
};

function isInstallFile(path: string): boolean {
  const prefix = `${COLLECTIONS_DIR}/`;
  if (!path.startsWith(prefix)) return false;
  const parts = path.slice(prefix.length).split('/');
  return parts.length === 2 && parts[1] === INSTALL_FILE;
}

/** Whether path is a file only Atlas writes for the library itself. */
export function isLibraryOwnFile(path: string): boolean {
  return path === LIBRARY_FILE || collectionOfCollectionFile(path) !== null || isInstallFile(path);
}

/** Whether path is one of the files the library is read from. */
export function isLibraryFile(path: string): boolean {
  return path === LIBRARY_FILE || collectionOfCollectionFile(path) !== null || isRecordFileCandidate(path);
}

/** The collection a library file belongs to, by the folder it lies in. */
export const collectionOfLibraryFile = (path: string): string | null => collectionIdOfPath(path);
