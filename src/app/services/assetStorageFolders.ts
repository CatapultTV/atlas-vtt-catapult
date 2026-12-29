import type { App } from 'obsidian';
import { ensureAdapterFolder } from '../plugin/vaultFolders';
import { ensureAtlasStorageRoot } from '../atlasStorageInit';
import { ATLAS_VTT_DIR, remapAtlasStoragePath } from './assetPaths';

/** Creates a storage-aware folder through Obsidian's vault API. */
export async function ensureAssetDirectory(app: App, path: string): Promise<void> {
  path = remapAtlasStoragePath(path);
  const rootAtCall = ATLAS_VTT_DIR;
  if (path === rootAtCall || path.startsWith(`${rootAtCall}/`)) {
    const relative = path.slice(rootAtCall.length);
    const resolvedRoot = await ensureAtlasStorageRoot(app);
    path = resolvedRoot + relative;
  }
  try {
    if (!app.vault.getAbstractFileByPath(path)) await app.vault.createFolder(path);
  } catch (error) {
    if (error instanceof Error && !error.message.includes('already exists')) {
      console.error('[AssetService] Error creating folder:', path, error);
    }
  }
}

/** Ensures a storage-aware folder through the adapter for migration and sync operations. */
export async function ensureAssetDirectoryViaAdapter(app: App, path: string): Promise<void> {
  path = remapAtlasStoragePath(path);
  const rootAtCall = ATLAS_VTT_DIR;
  if (path === rootAtCall || path.startsWith(`${rootAtCall}/`)) {
    const relative = path.slice(rootAtCall.length);
    const resolvedRoot = await ensureAtlasStorageRoot(app);
    path = resolvedRoot + relative;
  }
  await ensureAdapterFolder(app, path);
}
