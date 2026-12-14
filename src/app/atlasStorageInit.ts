import { Modal, TFolder, type App } from 'obsidian';
import { ensureFolder } from './plugin/vaultFolders';
import { ATLAS_VTT_DIR, setAtlasStoragePath } from './services/assetPaths';
import { t } from './i18n';

const STORAGE_PATH_KEY = 'atlas-vtt:storage-path';

let missingPrompt: Promise<boolean> | null = null;

/** Whether the configured storage root currently exists as a folder in the vault. */
export function hasAtlasStorage(app: App): boolean {
  return app.vault.getFolderByPath(ATLAS_VTT_DIR) !== null;
}

/**
 * Selects Atlas' storage root once at startup. A saved path is trusted when it still exists;
 * only a missing saved path causes a single vault-wide folder lookup.
 */
export async function initializeAtlasStorage(app: App): Promise<boolean> {
  const saved = app.loadLocalStorage(STORAGE_PATH_KEY);
  const savedPath = typeof saved === 'string' && saved.trim() ? saved.trim() : null;

  if (savedPath) {
    setAtlasStoragePath(savedPath);
    if (app.vault.getFolderByPath(savedPath) || await app.vault.adapter.exists(savedPath)) return true;
  }

  const folders = app.vault.getAllLoadedFiles().filter((file): file is TFolder => file instanceof TFolder && file.name === 'atlas-vtt');
  const discovered = folders[0];
  if (discovered) {
    setAtlasStoragePath(discovered.path);
    app.saveLocalStorage(STORAGE_PATH_KEY, discovered.path);
    return true;
  }

  if (savedPath) {
    // Keep the last known location so a later confirmation recreates it there, not at the vault root.
    return false;
  }

  // A first-time installation has no remembered location and no existing Atlas folder.
  setAtlasStoragePath('atlas-vtt');
  await ensureFolder(app, ATLAS_VTT_DIR);
  app.saveLocalStorage(STORAGE_PATH_KEY, ATLAS_VTT_DIR);
  return false;
}

/**
 * Checks the storage folder before Atlas reads or writes it. If it has disappeared,
 * the GM may recreate it at its last known location or leave Atlas until it is restored.
 */
export function ensureAtlasStorageAvailable(app: App): Promise<boolean> {
  if (hasAtlasStorage(app)) return Promise.resolve(true);
  if (missingPrompt) return missingPrompt;

  missingPrompt = new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (available: boolean): void => {
      if (settled) return;
      settled = true;
      modal.close();
      missingPrompt = null;
      if (!available) {
        for (const leaf of app.workspace.getLeavesOfType('atlas-vtt')) leaf.detach();
        for (const leaf of app.workspace.getLeavesOfType('atlas-vtt-dashboard')) leaf.detach();
      }
      resolve(available);
    };

    const modal = new Modal(app);
    modal.setTitle(t('notice.storageMissingTitle'));
    modal.onOpen = () => {
      modal.contentEl.createEl('p', { text: t('notice.storageMissingBody', { path: ATLAS_VTT_DIR }) });
      const buttons = modal.contentEl.createDiv({ cls: 'modal-button-container' });
      const recreate = buttons.createEl('button', { text: t('notice.storageRecreate'), cls: 'mod-cta' });
      recreate.addEventListener('click', () => {
        void ensureFolder(app, ATLAS_VTT_DIR).then(() => finish(true)).catch((error: unknown) => {
          console.error('[Atlas] Could not recreate its storage folder:', error);
          finish(false);
        });
      });
      const leave = buttons.createEl('button', { text: t('notice.storageLeave') });
      leave.addEventListener('click', () => finish(false));
    };
    modal.onClose = () => {
      if (!settled) {
        settled = true;
        missingPrompt = null;
        resolve(false);
      }
    };
    modal.open();
  });
  return missingPrompt;
}

/** Follows the move of the storage folder itself or of any folder containing it. */
export function followAtlasStorageMove(app: App, oldPath: string, newPath: string): boolean {
  const current = ATLAS_VTT_DIR;
  if (current !== oldPath && !current.startsWith(`${oldPath}/`)) return false;
  const suffix = current === oldPath ? '' : current.slice(oldPath.length + 1);
  const next = suffix ? `${newPath}/${suffix}` : newPath;
  setAtlasStoragePath(next);
  app.saveLocalStorage(STORAGE_PATH_KEY, next);
  return true;
}
