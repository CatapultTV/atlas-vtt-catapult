import { ATLAS_VTT_DIR, COLLECTIONS_DIR, collectionFolderPath, collectionIdOfPath } from '../assetPaths';
import { recordFilePath } from '../vault-sync/assetFiles';

export { recordFilePath };

/** Library-wide facts shared by every device. */
export let LIBRARY_FILE = ATLAS_VTT_DIR + '/library.json';

/** Visible legacy index, read only until the library files have been written. */
export let LEGACY_INDEX_FILE = ATLAS_VTT_DIR + '/assets-metadata.json';

/** A collection's own record, stored beside its assets. */
export const COLLECTION_FILE = 'collection.json';

/** The last import or export installed for a collection. */
export const INSTALL_FILE = 'install.json';

/** Called by the storage resolver whenever Atlas's root folder changes. */
export function setLibraryStorageRoot(root: string): void {
  LIBRARY_FILE = root + '/library.json';
  LEGACY_INDEX_FILE = root + '/assets-metadata.json';
}

export const collectionFilePath = (collectionId: string): string => collectionFolderPath(collectionId) + '/' + COLLECTION_FILE;
export const installFilePath = (collectionId: string): string => collectionFolderPath(collectionId) + '/' + INSTALL_FILE;

const escapeRegExp = (value: string): string => value.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&');
const collectionFilePattern = (): RegExp =>
  new RegExp('^' + escapeRegExp(COLLECTIONS_DIR) + '/([^/]+)/collection\\.json$');

/** The collection whose collection.json this is, or null. */
export function collectionOfCollectionFile(path: string): string | null {
  return collectionFilePattern().exec(path)?.[1] ?? null;
}

/** Folders whose JSON files can hold asset records; snapshots and collection files never do. */
const recordFilePattern = (): RegExp =>
  new RegExp('^' + escapeRegExp(COLLECTIONS_DIR) + '/[^/]+/(maps|scenes|encounters|players|characters|statblocks|tokens|notes)/.+\\.json$');

/** Whether path may hold an asset record. */
export const isRecordFileCandidate = (path: string): boolean => recordFilePattern().test(path);

const installFilePattern = (): RegExp =>
  new RegExp('^' + escapeRegExp(COLLECTIONS_DIR) + '/[^/]+/install\\.json$');

/** Whether path is a file only Atlas writes for the library itself. */
export function isLibraryOwnFile(path: string): boolean {
  return path === LIBRARY_FILE || collectionOfCollectionFile(path) !== null || installFilePattern().test(path);
}

/** Whether path is one of the files the library is read from. */
export function isLibraryFile(path: string): boolean {
  return path === LIBRARY_FILE || collectionOfCollectionFile(path) !== null || isRecordFileCandidate(path);
}

/** The collection a library file belongs to, by the folder it lies in. */
export const collectionOfLibraryFile = (path: string): string | null => collectionIdOfPath(path);
