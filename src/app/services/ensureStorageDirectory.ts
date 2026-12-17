import type { App } from 'obsidian';
import { ATLAS_VTT_DIR } from './assetPaths';

/** Creates a storage directory only while its captured root is still current. */
export async function ensureStorageDirectory(app: App, storageRoot: string, relativePath: string): Promise<void> {
  if (ATLAS_VTT_DIR !== storageRoot) return;
  const path = relativePath ? `${storageRoot}/${relativePath}` : storageRoot;
  if (app.vault.getAbstractFileByPath(path)) return;
  const stat = await app.vault.adapter.stat(path);
  if (stat?.type === 'folder' || ATLAS_VTT_DIR !== storageRoot) return;
  await app.vault.createFolder(path);
}
