import { App } from 'obsidian';
import { DataFileMigration } from '../utils/dataFileMigration';
import { ATLAS_VTT_DIR } from '../services/assetPaths';
import { LIBRARY_FILE } from '../services/library/libraryPaths';

const migrationFlagPath = (): string => `${ATLAS_VTT_DIR}/.atlas-data/migration-completed.json`;
const legacySettingsPath = (): string => `${ATLAS_VTT_DIR}/settings.json`;
const migratedSettingsPath = (): string => `${ATLAS_VTT_DIR}/.atlas-data/settings.json`;

/**
 * A flag without migrated settings means an earlier migration was interrupted;
 * dropping the flag lets it run again.
 */
async function clearStaleMigrationFlag(app: App): Promise<void> {
  const { adapter } = app.vault;
  if (!(await adapter.exists(migrationFlagPath()))) return;

  const migratedSettingsExist = await adapter.exists(migratedSettingsPath());
  const legacySettingsExist = await adapter.exists(legacySettingsPath());
  if (migratedSettingsExist || !legacySettingsExist) return;

  try {
    await adapter.remove(migrationFlagPath());
  } catch (error) {
    console.error('[Atlas] Failed to remove stale migration flag:', error);
  }
}

/**
 * Moves Atlas-owned data files from their legacy locations into the storage
 * folder's hidden data directory. A vault whose library is in its files was
 * set up by this version, so its synced files must not be hidden.
 */
export async function runStartupMigration(app: App): Promise<void> {
  if (await app.vault.adapter.exists(LIBRARY_FILE)) return;
  await clearStaleMigrationFlag(app);

  const migration = new DataFileMigration(app);
  if (await migration.needsMigration()) await migration.migrate();
}
