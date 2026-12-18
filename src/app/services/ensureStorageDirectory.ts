import type { App } from 'obsidian';
import { ATLAS_VTT_DIR, isAtlasStorageRecoveryPaused } from './assetPaths';

/**
 * Ensures a child of the already-existing storage root. Never creates the root:
 * if a move has removed the captured path, a stale initializer must not bring it back.
 */
export async function ensureStorageDirectory(app: App, storageRoot: string, relativePath: string): Promise<void> {
  if (isAtlasStorageRecoveryPaused() || ATLAS_VTT_DIR !== storageRoot || !relativePath) return;
  if ((await app.vault.adapter.stat(storageRoot))?.type !== 'folder') return;
  if (ATLAS_VTT_DIR !== storageRoot) return;

  const path = `${storageRoot}/${relativePath}`;
  if (app.vault.getAbstractFileByPath(path) || (await app.vault.adapter.stat(path))?.type === 'folder') return;
  if (isAtlasStorageRecoveryPaused() || ATLAS_VTT_DIR !== storageRoot) return;
  await app.vault.createFolder(path);
}
