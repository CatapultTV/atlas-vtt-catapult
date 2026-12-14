import { TFile, type App } from 'obsidian';
import type { Asset, EncounterAsset } from '../services/AssetService';
import { ATLAS_VTT_DIR, onAtlasStoragePathChange } from '../services/assetPaths';
import { ATLAS_VTT_DIR } from '../services/assetPaths';

/** Where encounter thumbnails are written; Atlas removes only files of this folder. */
export const ENCOUNTER_THUMBNAIL_DIR = `${ATLAS_VTT_DIR}/assets/encounter-thumbnails`;

let folderInUrl = `/${ENCOUNTER_THUMBNAIL_DIR}/`;
onAtlasStoragePathChange((path) => {
  ENCOUNTER_THUMBNAIL_DIR = `${path}/assets/encounter-thumbnails`;
  folderInUrl = `/${ENCOUNTER_THUMBNAIL_DIR}/`;
});

/**
 * The vault path of the thumbnail an encounter's `thumbnailUrl` names, or null for one outside
 * the encounter thumbnails' folder. The URL is the resource address of the device that saved it
 * (`app://<id>/<absolute path>?<mtime>`), which no other device or vault can load, so the
 * thumbnail is found by its file name in this vault's folder.
 */
export function encounterThumbnailPath(url: string | undefined): string | null {
  if (!url) return null;
  let address = url.split('?')[0] ?? '';
  try {
    address = decodeURI(address);
  } catch {
    // A malformed escape is read as written.
  }
  const at = address.lastIndexOf(folderInUrl);
  const name = at < 0 ? '' : address.slice(at + folderInUrl.length);
  return name && !name.includes('/') ? `${ENCOUNTER_THUMBNAIL_DIR}/${name}` : null;
}

/**
 * Whether another encounter of `assets` names the thumbnail `encounter` names (`encounterThumbnailPath`): a copy
 * in another collection keeps its original's, and an installed collection beside its original names the same files.
 */
export function thumbnailNamedByAnother(encounter: Pick<EncounterAsset, 'id' | 'thumbnailUrl'>, assets: readonly Asset[]): boolean {
  const thumbnail = encounterThumbnailPath(encounter.thumbnailUrl);
  return thumbnail !== null && assets.some((other) => other.id !== encounter.id && other.type === 'encounter' && encounterThumbnailPath(other.thumbnailUrl) === thumbnail);
}

/** The thumbnail file of this vault an encounter's `thumbnailUrl` names (`encounterThumbnailPath`), or null. */
export function encounterThumbnailFile(app: App, url: string | undefined): TFile | null {
  const path = encounterThumbnailPath(url);
  const file = path ? app.vault.getAbstractFileByPath(path) : null;
  return file instanceof TFile ? file : null;
}
