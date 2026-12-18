import type { App } from 'obsidian';
import { ensureAdapterFolder } from '../plugin/vaultFolders';
import { ATLAS_VTT_DIR, getAtlasStorageRevision, isAtlasStorageRecoveryPaused } from './assetPaths';

/** Creates an asset directory only beneath the current, existing Atlas storage root. */
export async function ensureAssetDirectory(
  app: App,
  path: string,
  expectedRevision = getAtlasStorageRevision(),
): Promise<void> {
  const root = ATLAS_VTT_DIR;
  if (isAtlasStorageRecoveryPaused()) return;
  if (getAtlasStorageRevision() !== expectedRevision || !path.startsWith(`${root}/`)) return;
  if ((await app.vault.adapter.stat(root))?.type !== 'folder') return;
  if (getAtlasStorageRevision() !== expectedRevision || ATLAS_VTT_DIR !== root) return;

  try {
    if (app.vault.getAbstractFileByPath(path) || (await app.vault.adapter.stat(path))?.type === 'folder') return;
    if (getAtlasStorageRevision() !== expectedRevision || ATLAS_VTT_DIR !== root) return;
    await app.vault.createFolder(path);
  } catch (error) {
    if (error instanceof Error && !error.message.includes('already exists')) {
      console.error('[AssetService] Error creating folder:', path, error);
    }
  }
}

/** Creates an asset directory through the adapter without recreating a missing storage root. */
export async function ensureAssetDirectoryViaAdapter(
  app: App,
  path: string,
  expectedRevision = getAtlasStorageRevision(),
): Promise<void> {
  const root = ATLAS_VTT_DIR;
  if (isAtlasStorageRecoveryPaused()) return;
  if (getAtlasStorageRevision() !== expectedRevision || !path.startsWith(`${root}/`)) return;
  if ((await app.vault.adapter.stat(root))?.type !== 'folder') return;
  if (getAtlasStorageRevision() !== expectedRevision || ATLAS_VTT_DIR !== root) return;
  await ensureAdapterFolder(app, path);
}

/** Ensures a collection's directories, stopping if its storage root moves mid-operation. */
export async function ensureAssetCollectionStructure(app: App, collectionName: string): Promise<void> {
  if (isAtlasStorageRecoveryPaused()) return;
  const root = ATLAS_VTT_DIR;
  const revision = getAtlasStorageRevision();
  const collection = `${root}/collections/${collectionName}`;
  await ensureAssetDirectory(app, collection, revision);

  const subdirectories = ['tokens', 'notes', 'statblocks', 'maps', 'characters', 'scenes', 'encounters', 'players'];
  for (const name of subdirectories) {
    if (getAtlasStorageRevision() !== revision || ATLAS_VTT_DIR !== root) return;
    await ensureAssetDirectory(app, `${collection}/${name}`, revision);
  }
}
