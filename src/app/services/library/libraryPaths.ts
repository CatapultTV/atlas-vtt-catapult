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

const collectionFilePattern = (): RegExp => new RegExp(`^${COLLECTIONS_DIR}/([^/]+)/${COLLECTION_FILE.replace('.', '\\\\.')}\$`);
export function collectionOfCollectionFile(path: string): string | null {
  return collectionFilePattern().exec(path)?.[1] ?? null;
}

const recordFilePattern = (): RegExp => new RegExp(`^${COLLECTIONS_DIR}/[^/]+/(maps|scenes|encounters|players|characters|statblocks|tokens|notes)/.+\\.json\$`);
export const isRecordFileCandidate = (path: string): boolean => recordFilePattern().test(path);

const installFilePattern = (): RegExp => new RegExp(`^${COLLECTIONS_DIR}/[^/]+/${INSTALL_FILE.replace('.', '\\\\.')}\$`);
export function isLibraryOwnFile(path: string): boolean {
  return path === LIBRARY_FILE || collectionOfCollectionFile(path) !== null || installFilePattern().test(path);
}
export function isLibraryFile(path: string): boolean {
  return path === LIBRARY_FILE || collectionOfCollectionFile(path) !== null || isRecordFileCandidate(path);
}
export const collectionOfLibraryFile = (path: string): string | null => collectionIdOfPath(path);
