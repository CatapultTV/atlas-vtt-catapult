import { afterEach, describe, expect, it } from 'vitest';
import {
  ATLAS_VTT_DIR,
  COLLECTIONS_DIR,
  GLOBAL_ASSETS_DIR,
  THUMBNAIL_DIR,
  collectionFolderPath,
  collectionIdOfPath,
  setAtlasStorageRoot,
} from '../../src/app/services/assetPaths';
import {
  LIBRARY_FILE,
  LEGACY_INDEX_FILE,
  collectionOfCollectionFile,
  isRecordFileCandidate,
  setLibraryStorageRoot,
} from '../../src/app/services/library/libraryPaths';
import { getDataFilePath } from '../../src/app/utils/dataFileMigration';
import { snapshotOwnerOf } from '../../src/app/snapshots/snapshotPaths';
import { MOODS_FOLDER, RECORDS_FOLDER, SOUNDS_DIR, setSoundStorageRoot } from '../../src/app/soundLibrary/soundFiles';
import { TEMPLATE_FOLDER, setTemplateStorageRoot } from '../../src/app/statblocks/library/templatePaths';

const DEFAULT_ROOT = 'atlas-vtt';
const MOVED_ROOT = 'worlds/(Current Campaign)/Atlas Data';

function setRoot(root: string): void {
  setAtlasStorageRoot(root);
  setLibraryStorageRoot(root);
  setSoundStorageRoot(root);
  setTemplateStorageRoot(root);
}

afterEach(() => setRoot(DEFAULT_ROOT));

describe('movable Atlas storage paths', () => {
  it('updates the paths used by each storage subsystem', () => {
    setRoot(MOVED_ROOT);

    expect(ATLAS_VTT_DIR).toBe(MOVED_ROOT);
    expect(COLLECTIONS_DIR).toBe(`${MOVED_ROOT}/collections`);
    expect(GLOBAL_ASSETS_DIR).toBe(`${MOVED_ROOT}/assets`);
    expect(THUMBNAIL_DIR).toBe(`${MOVED_ROOT}/assets/thumbnails`);
    expect(LIBRARY_FILE).toBe(`${MOVED_ROOT}/library.json`);
    expect(LEGACY_INDEX_FILE).toBe(`${MOVED_ROOT}/assets-metadata.json`);
    expect(SOUNDS_DIR).toBe(`${MOVED_ROOT}/sounds`);
    expect(MOODS_FOLDER).toBe(`${MOVED_ROOT}/sounds/moods`);
    expect(RECORDS_FOLDER).toBe(`${MOVED_ROOT}/sounds/records`);
    expect(TEMPLATE_FOLDER).toBe(`${MOVED_ROOT}/statblock-templates`);
  });

  it('matches collection and record paths under the moved root', () => {
    setRoot(MOVED_ROOT);

    expect(collectionFolderPath('Orcs')).toBe(`${MOVED_ROOT}/collections/Orcs`);
    expect(collectionIdOfPath(`${MOVED_ROOT}/collections/Orcs/maps/Cave.json`)).toBe('Orcs');
    expect(collectionOfCollectionFile(`${MOVED_ROOT}/collections/Orcs/collection.json`)).toBe('Orcs');
    expect(isRecordFileCandidate(`${MOVED_ROOT}/collections/Orcs/maps/Cave.json`)).toBe(true);
  });

  it('matches snapshots and migrated data files under the moved root', () => {
    setRoot(MOVED_ROOT);

    expect(snapshotOwnerOf(`${MOVED_ROOT}/collections/Orcs/snapshots/scene-1/snapshot.json`))
      .toEqual({ collectionId: 'Orcs', sceneId: 'scene-1' });
    expect(getDataFilePath(`${MOVED_ROOT}/collections/Orcs/maps/Cave.thumb.jpg`))
      .toBe(`${MOVED_ROOT}/.atlas-data/collections/Orcs/maps/Cave.thumb.jpg`);
    expect(getDataFilePath(`${MOVED_ROOT}/settings.json`))
      .toBe(`${MOVED_ROOT}/.atlas-data/settings.json`);
  });
});
