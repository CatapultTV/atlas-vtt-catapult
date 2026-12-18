import { Modal, TFolder, type App } from 'obsidian';

function notifyStoragePathChanged(app: App, oldPath: string, newPath: string): void {
  const workspace = app.workspace as unknown as {
    trigger: (name: string, ...data: unknown[]) => void;
  };
  workspace.trigger('atlas-vtt:storage-path-changed', oldPath, newPath);
}
import { ensureFolder } from './plugin/vaultFolders';
import { ATLAS_VTT_DIR, getAtlasStorageRevision, isAtlasStorageRecoveryPaused, setAtlasStoragePath, setAtlasStorageRecoveryPaused } from './services/assetPaths';
import { t } from './i18n';

const STORAGE_PATH_KEY = 'atlas-vtt:storage-path';

let missingPrompt: Promise<boolean> | null = null;
const storageInitializations = new WeakMap<App, Promise<boolean>>();
const STORAGE_MOVE_SETTLE_MS = 3000;

/** Prefer the populated folder over an empty stale root recreated by an operation already in flight. */
function findAtlasStorageFolder(app: App, excludedPath?: string): TFolder | undefined {
  const files = app.vault.getAllLoadedFiles();
  return files
    .filter((file): file is TFolder => file instanceof TFolder && file.name === 'atlas-vtt' && file.path !== excludedPath)
    .sort((a, b) => {
      const aContents = files.filter((file) => file.path.startsWith(`${a.path}/`)).length;
      const bContents = files.filter((file) => file.path.startsWith(`${b.path}/`)).length;
      return bContents - aContents || a.path.length - b.path.length || a.path.localeCompare(b.path);
    })[0];
}

function waitForStorageMove(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, STORAGE_MOVE_SETTLE_MS));
}

async function ensureStorageFolder(app: App): Promise<boolean> {
  const storageRoot = ATLAS_VTT_DIR;
  const revision = getAtlasStorageRevision();
  await ensureFolder(app, storageRoot);
  if (getAtlasStorageRevision() !== revision) return false;
  if ((await app.vault.adapter.stat(storageRoot))?.type !== 'folder') return false;

  await ensureFolder(app, `${storageRoot}/assets`);
  if (getAtlasStorageRevision() !== revision) return false;
  await ensureFolder(app, `${storageRoot}/collections`);
  return getAtlasStorageRevision() === revision;
}

/** Whether the configured storage root currently exists as a folder in the vault. */
export async function hasAtlasStorage(app: App): Promise<boolean> {
  return app.vault.getFolderByPath(ATLAS_VTT_DIR) !== null || (await app.vault.adapter.stat(ATLAS_VTT_DIR))?.type === 'folder';
}

/**
 * Selects Atlas' storage root once at startup. A saved path is trusted when it still exists;
 * a missing saved path is preserved for the explicit recovery prompt; it is never scanned or recreated here.
 */
export async function initializeAtlasStorage(app: App): Promise<boolean> {
  let initialization = storageInitializations.get(app);
  if (!initialization) {
    initialization = initializeAtlasStorageOnce(app);
    storageInitializations.set(app, initialization);
  }
  try {
    return await initialization;
  } catch (error) {
    storageInitializations.delete(app);
    throw error;
  }
}

async function initializeAtlasStorageOnce(app: App): Promise<boolean> {
  const saved: unknown = app.loadLocalStorage(STORAGE_PATH_KEY) as unknown;
  const savedValue = typeof saved === 'string' ? saved.trim().split('/').filter(Boolean).join('/') : '';
  const savedPath = savedValue.split('/').at(-1) === 'atlas-vtt' ? savedValue : null;

  if (savedPath) {
    setAtlasStoragePath(savedPath);
    if (app.vault.getFolderByPath(savedPath) || (await app.vault.adapter.stat(savedPath))?.type === 'folder') return true;
  }

  if (savedPath) {
    // A previously used folder went missing. Do not scan or recreate it without asking the GM.
    // Keep the last known path so the recovery prompt can offer both choices.
    return false;
  }

  // First installation only: use an existing folder if there is one, otherwise create the default.
  const folders = app.vault.getAllLoadedFiles()
    .filter((file): file is TFolder => file instanceof TFolder && file.name === 'atlas-vtt')
    .sort((a, b) => a.path.length - b.path.length || a.path.localeCompare(b.path));
  const discovered = folders[0];
  if (discovered) {
    setAtlasStoragePath(discovered.path);
    app.saveLocalStorage(STORAGE_PATH_KEY, discovered.path);
    return true;
  }

  // A first-time installation has no remembered location and no existing Atlas folder.
  setAtlasStoragePath('atlas-vtt');
  if (!await ensureStorageFolder(app)) return false;
  app.saveLocalStorage(STORAGE_PATH_KEY, ATLAS_VTT_DIR);
  return false;
}

function leaveAtlas(app: App): void {
  app.workspace.iterateAllLeaves((leaf) => {
    if (leaf.view.getViewType().startsWith('atlas-vtt')) leaf.detach();
  });
}

/**
 * Checks the storage folder before Atlas reads or writes it. If it has disappeared,
 * the GM may recreate it at its last known location or leave Atlas until it is restored.
 */
export async function ensureAtlasStorageAvailable(app: App): Promise<boolean> {
  const initialization = storageInitializations.get(app);
  if (initialization) await initialization;
  if (!isAtlasStorageRecoveryPaused() && await hasAtlasStorage(app)) return true;
  const missingPath = ATLAS_VTT_DIR;
  setAtlasStorageRecoveryPaused(true);
  if (missingPrompt) return missingPrompt;

  // Obsidian can report the old folder as deleted before the move is fully visible.
  // Pause storage writers while the rename settles, then discover the moved folder.
  await waitForStorageMove();
  if (missingPrompt) return missingPrompt;
  const movedFolder = findAtlasStorageFolder(app, missingPath);
  if (movedFolder) {
    const oldPath = ATLAS_VTT_DIR;
    setAtlasStoragePath(movedFolder.path);
    app.saveLocalStorage(STORAGE_PATH_KEY, movedFolder.path);
    notifyStoragePathChanged(app, oldPath, movedFolder.path);
    setAtlasStorageRecoveryPaused(false);
    return true;
  }

  missingPrompt = new Promise<boolean>((resolve) => {
    let settled = false;
    let closeModal: (() => void) | null = null;
    const finish = (available: boolean): void => {
      if (settled) return;
      settled = true;
      closeModal?.();
      missingPrompt = null;
      if (!available) leaveAtlas(app);
      else setAtlasStorageRecoveryPaused(false);
      resolve(available);
    };

    const modal = new Modal(app);
    closeModal = () => modal.close();
    modal.setTitle(t('notice.storageMissingTitle'));
    modal.onOpen = () => {
      const message = modal.contentEl.createEl('p', { text: t('notice.storageMissingBody', { path: ATLAS_VTT_DIR }) });
      const buttons = modal.contentEl.createDiv({ cls: 'modal-button-container' });
      const scan = buttons.createEl('button', { text: t('notice.storageScan'), cls: 'mod-cta' });
      scan.addEventListener('click', () => {
        const discovered = findAtlasStorageFolder(app, ATLAS_VTT_DIR);
        if (!discovered) {
          message.setText(t('notice.storageScanNotFound'));
          return;
        }
        const oldPath = ATLAS_VTT_DIR;
        setAtlasStoragePath(discovered.path);
        app.saveLocalStorage(STORAGE_PATH_KEY, discovered.path);
        notifyStoragePathChanged(app, oldPath, discovered.path);
        finish(true);
      });
      const recreate = buttons.createEl('button', { text: t('notice.storageRecreate') });
      recreate.addEventListener('click', () => {
        void ensureStorageFolder(app).then((created) => {
          if (!created) return;
          app.saveLocalStorage(STORAGE_PATH_KEY, ATLAS_VTT_DIR);
          finish(true);
        }).catch((error: unknown) => {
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
        leaveAtlas(app);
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
  if (current === oldPath && newPath.slice(newPath.lastIndexOf('/') + 1) !== 'atlas-vtt') return false;
  if (current !== oldPath && !current.startsWith(`${oldPath}/`)) return false;
  const suffix = current === oldPath ? '' : current.slice(oldPath.length + 1);
  const next = suffix ? `${newPath}/${suffix}` : newPath;
  setAtlasStoragePath(next);
  app.saveLocalStorage(STORAGE_PATH_KEY, next);
  setAtlasStorageRecoveryPaused(false);
  notifyStoragePathChanged(app, current, next);
  return true;
}

/** Uses a manually supplied path to an existing atlas-vtt folder after automatic discovery failed. */
export async function setAtlasStorageLocation(app: App, path: string): Promise<boolean> {
  const normalized = path.trim().split('/').filter(Boolean).join('/');
  if (!normalized || normalized.split('/').at(-1) !== 'atlas-vtt') return false;
  const folder = app.vault.getFolderByPath(normalized);
  if (!folder) return false;

  const oldPath = ATLAS_VTT_DIR;
  if (oldPath === normalized) {
    app.saveLocalStorage(STORAGE_PATH_KEY, normalized);
    return true;
  }
  if (await hasAtlasStorage(app)) return false;

  // This is a path selection, not a real vault rename. Notify Atlas' own listeners;
  // synthesizing Obsidian's internal rename event makes its file-rename handler crash.
  setAtlasStoragePath(normalized);
  app.saveLocalStorage(STORAGE_PATH_KEY, normalized);
  setAtlasStorageRecoveryPaused(false);
  notifyStoragePathChanged(app, oldPath, normalized);
  return true;
}
