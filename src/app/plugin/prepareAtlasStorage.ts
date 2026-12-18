import type { App } from 'obsidian';
import { ensureAtlasStorageAvailable, hasAtlasStorage } from '../atlasStorageInit';
import { runStartupMigration } from './startupMigration';

/** Resolve the remembered or moved storage folder before running migrations. */
export async function prepareAtlasStorage(app: App, existingInstallation: Promise<boolean>): Promise<void> {
  await existingInstallation;
  if (!await hasAtlasStorage(app)) await ensureAtlasStorageAvailable(app);
  if (await hasAtlasStorage(app)) await runStartupMigration(app);
}
