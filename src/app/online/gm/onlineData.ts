import type { App } from 'obsidian';
import { ensureAdapterFolder } from '../../plugin/vaultFolders';
import { ATLAS_VTT_DIR, onAtlasStoragePathChange } from '../../services/assetPaths';

let dataFolder = `${ATLAS_VTT_DIR}/.atlas-data`;
let dataPath = `${dataFolder}/online.json`;
let unreadablePath = `${dataFolder}/online.unreadable.json`;

onAtlasStoragePathChange((path) => {
  dataFolder = `${path}/.atlas-data`;
  dataPath = `${dataFolder}/online.json`;
  unreadablePath = `${dataFolder}/online.unreadable.json`;
});

/** Where online play keeps its device-local data. */
export interface OnlineDataFile {
  read(): Promise<unknown>;
  write(data: unknown): Promise<void>;
}

export function onlineDataFile(app: App): OnlineDataFile {
  const { adapter } = app.vault;
  return {
    read: async () => {
      if (!(await adapter.exists(dataPath))) return null;
      try {
        return JSON.parse(await adapter.read(dataPath)) as unknown;
      } catch (error) {
        console.error('[Atlas] Online play\'s data could not be read:', error);
        if (await adapter.exists(unreadablePath)) await adapter.remove(unreadablePath);
        await adapter.copy(dataPath, unreadablePath);
        return null;
      }
    },
    write: async (data) => {
      await ensureAdapterFolder(app, dataFolder);
      await adapter.write(dataPath, JSON.stringify(data));
    },
  };
}
