import type { App } from 'obsidian';
import { migratePlayerResourceVisibility } from '../resources/playerVisibilityMigration';
import { AssetService } from '../services/AssetService';
import { storeLegacyCollectionResources } from '../services/collectionScenes';
import { SettingsService } from '../services/SettingsService';

/** Carries legacy collection bars into resources once per collection and vault. */
export async function carryOverTokenBars(app: App, settingsService: SettingsService): Promise<void> {
  await settingsService.initialize();
  const assets = AssetService.getInstance(app);
  await assets.initialize();
  await storeLegacyCollectionResources(app);
  await migratePlayerResourceVisibility(settingsService, assets);
}
