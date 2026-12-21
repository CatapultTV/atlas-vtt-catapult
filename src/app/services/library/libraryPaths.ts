import { ATLAS_VTT_DIR, COLLECTIONS_DIR, collectionFolderPath, collectionIdOfPath } from '../assetPaths';
import { recordFileIn, recordFilePath } from '../vault-sync/assetFiles';

export { recordFileIn, recordFilePath };

/**
 * Library-wide facts every device shares: the default collection, the vault's publisher id.
 * Library files lie in no dot folder, which Obsidian Sync, Remotely Save and Self-hosted LiveSync
 * skip, and Atlas gives none a name that begins with `_`, which Remotely Save skips too.
 */
export let LIBRARY_FILE = `${ATLAS_VTT_DIR}/library.json`;

/** Where versions before the hidden cache kept the index. */
export let LEGACY_INDEX_FILE = `${ATLAS_VTT_DIR}/assets-metadata.json`;

/** A collection's own record (name, settings, tags), in its folder so it moves and syncs with it. */
export const COLLECTION_FILE = 'collection.json';

/** What the collection's last import or export installed; the baseline of its next update. */
export const INSTALL_FILE = 'install.json';

let COLLECTION_FILE_PATTERN = collectionFilePattern();
let RECORD_FILE_PATTERN = recordFilePattern();
let INSTALL_FILE_PATTERN = installFilePattern();

function collectionFilePattern(): RegExp {
  return new RegExp(`^${COLLECTIONS_DIR}/([^/]+)/${COLLECTION_FILE.replace('.', '\\\\.')}$`);
}

function recordFilePattern(): RegExp {
  return new RegExp(`^${COLLECTIONS_DIR}/[^/]+/(maps|scenes|encounters|players|characters|statblocks|tokens|notes)/.+\\\\.json$`);
}

function installFilePattern(): RegExp {
  return new RegExp(`^${COLLECTIONS_DIR}/[^/]+/${INSTALL_FILE.replace('.', '\\\\.')}$`);
}

/** Updates paths and matchers when the storage folder is moved. */
export function setLibraryStoragePath(): void {
  LIBRARY_FILE = `${ATLAS_VTT_DIR}/library.json`;
  LEGACY_INDEX_FILE = `${ATLAS_VTT_DIR}/assets-metadata.json`;
  COLLECTION_FILE_PATTERN = collectionFilePattern();
  RECORD_FILE_PATTERN = recordFilePattern();
  INSTALL_FILE_PATTERN = installFilePattern();
}

export const collectionFilePath = (collectionId: string): string => `${collectionFolderPath(collectionId)}/${COLLECTION_FILE}`;

export const installFilePath = (collectionId: string): string => `${collectionFolderPath(collectionId)}/${INSTALL_FILE}`;

/** The collection whose `collection.json` this is, or null. */
export function collectionOfCollectionFile(path: string): string | null {
  return COLLECTION_FILE_PATTERN.exec(path)?.[1] ?? null;
}

/** Whether a path may hold an asset record. */
export const isRecordFileCandidate = (path: string): boolean => RECORD_FILE_PATTERN.test(path);

/** Whether a path is a file only Atlas writes for the library itself. */
export function isLibraryOwnFile(path: string): boolean {
  return path === LIBRARY_FILE || collectionOfCollectionFile(path) !== null || INSTALL_FILE_PATTERN.test(path);
}

/** Whether a path is one of the files the library is read from. */
export function isLibraryFile(path: string): boolean {
  return path === LIBRARY_FILE || collectionOfCollectionFile(path) !== null || isRecordFileCandidate(path);
}

/** The collection a library file belongs to, by the folder it lies in. */
export const collectionOfLibraryFile = (path: string): string | null => collectionIdOfPath(path);
