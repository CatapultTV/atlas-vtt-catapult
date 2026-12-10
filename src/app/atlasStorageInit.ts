import type { App } from 'obsidian';
import { DEFAULT_ATLAS_VTT_DIR, setAtlasStorageRoot } from './services/assetPaths';
import { setLibraryStorageRoot } from './services/library/libraryPaths';
import { setSoundStorageRoot } from './soundLibrary/soundFiles';
import { setTemplateStorageRoot } from './statblocks/library/templatePaths';
import { showNotice, showNoticeWithAction } from './ui/notice';
import { t } from './i18n';

/** A visible marker travels with the library and is included by vault sync tools. */
const STORAGE_MARKER = 'atlas-vtt-storage.json';

interface StorageMarker {
  format: 'atlas-vtt-storage';
  version: 1;
}

interface StorageCandidate {
  root: string;
}

let app: App | null = null;
let rootPath = DEFAULT_ATLAS_VTT_DIR;
let initialized = false;
let initialization: Promise<boolean> | null = null;
let existingInstallation = false;
let markerPending = false;
let allowIncompleteMarkedStorage = false;
let warningShown = false;
let rootRevision = 0;
let markerScanRevision = 0;
let warningNotice: ReturnType<typeof showNotice> | null = null;
let ambiguousStorage = false;
let storageNotice: ReturnType<typeof showNoticeWithAction> | null = null;
let storageChoiceKey: string | null = null;
let pendingStorageChoice: (() => Promise<void>) | null = null;
let pendingChoiceReady: Promise<void> | null = null;
let signalChoiceReady: (() => void) | null = null;
let cancelPendingInitialization: (() => void) | null = null;

function validRootPath(path: string): boolean {
  const parts = path.replace(/\\/g, '/').split('/');
  return parts.length > 0 &&
    parts.every((part) => part.length > 0 && part !== '.' && part !== '..' && !part.startsWith('.'));
}

function setRootPath(path: string): void {
  if (rootPath !== path) rootRevision++;
  rootPath = path;
  setAtlasStorageRoot(path);
  setLibraryStorageRoot(path);
  setSoundStorageRoot(path);
  setTemplateStorageRoot(path);
}

function markerPathFor(root: string): string {
  return `${root}/${STORAGE_MARKER}`;
}

async function readMarker(path: string): Promise<StorageMarker | null> {
  if (!app) return null;
  try {
    const parsed: unknown = JSON.parse(await app.vault.adapter.read(path));
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'format' in parsed &&
      parsed.format === 'atlas-vtt-storage' &&
      'version' in parsed &&
      parsed.version === 1
    ) return parsed as StorageMarker;
  } catch {
    // A partial or unreadable marker is not evidence of a valid Atlas library.
  }
  return null;
}

/**
 * The visible marker is only one part of a usable installation. Requiring a
 * library file prevents a marker synced ahead of its data from starting an
 * empty library on this device. The hidden cache is accepted for local legacy
 * installations; it is deliberately not required on another synced device.
 */
async function hasStorageData(root: string): Promise<boolean> {
  if (!app) return false;
  const paths = [
    `${root}/library.json`,
    `${root}/assets-metadata.json`,
    `${root}/.atlas-data/assets-metadata.json`,
  ];
  for (const path of paths) {
    const stat = await app.vault.adapter.stat(path);
    if (stat?.type === 'file' && stat.size > 0) return true;
  }
  return false;
}

/** Whether this folder has a non-empty file that a vault sync can carry. */
async function hasSyncableStorageData(root: string): Promise<boolean> {
  if (!app) return false;
  for (const path of [`${root}/library.json`, `${root}/assets-metadata.json`]) {
    const stat = await app.vault.adapter.stat(path);
    if (stat?.type === 'file' && stat.size > 0) return true;
  }
  return false;
}

/**
 * Obsidian's Vault API omits dot folders. That is intentional here: Atlas
 * storage must be in a visible folder, so walking every adapter directory to
 * find a marker that would be rejected anyway only slows large vaults down.
 */
async function findStorageCandidates(): Promise<StorageCandidate[]> {
  if (!app) return [];
  const markerPaths = app.vault.getFiles()
    .filter((file) => file.name === STORAGE_MARKER)
    .map((file) => file.path);

  const candidates: StorageCandidate[] = [];
  for (const path of markerPaths) {
    const root = path.slice(0, -(STORAGE_MARKER.length + 1));
    const marker = await readMarker(path);
    if (!marker) {
      showStorageWarning(t('storage.invalidMarker', { path }));
      throw new Error(`Unreadable Atlas storage marker: ${path}`);
    }
    if (!validRootPath(root)) {
      showStorageWarning(t('storage.hiddenFolder'));
      throw new Error('Atlas storage is inside a hidden folder');
    }
    candidates.push({ root });
  }
  return candidates;
}

function hideStorageChoice(): void {
  storageNotice?.hide();
  storageNotice = null;
  storageChoiceKey = null;
  pendingStorageChoice = null;
}

function clearStorageWarning(): void {
  warningNotice?.hide();
  warningNotice = null;
  warningShown = false;
}

function showStorageWarning(message: string): void {
  hideStorageChoice();
  if (warningShown) return;
  warningShown = true;
  warningNotice = showNotice(message, 0);
}

function showStorageChoice(message: string, actionLabel: string, action: () => Promise<void>): void {
  const key = `${message}\n${actionLabel}`;
  if (storageNotice && storageChoiceKey === key) return;
  hideStorageChoice();
  clearStorageWarning();
  pendingStorageChoice = action;
  storageChoiceKey = key;
  signalChoiceReady?.();
  storageNotice = showNoticeWithAction(message, actionLabel, () => {
    const selected = pendingStorageChoice;
    hideStorageChoice();
    if (selected) {
      void selected().catch((error: unknown) => {
        console.error('[Atlas] Choosing the storage folder failed:', error);
        showStorageWarning(t('storage.selectionFailed'));
      });
    }
  }, 0);
}

function waitForStorageSelection(appInstance: App): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    let settled = false;
    let scanning = false;
    let scanAgain = false;
    let createRef: ReturnType<typeof appInstance.vault.on> | null = null;
    let modifyRef: ReturnType<typeof appInstance.vault.on> | null = null;
    let deleteRef: ReturnType<typeof appInstance.vault.on> | null = null;
    let renameRef: ReturnType<typeof appInstance.vault.on> | null = null;

    pendingChoiceReady = new Promise<void>((ready) => { signalChoiceReady = ready; });

    const cleanup = (): void => {
      if (createRef) appInstance.vault.offref(createRef);
      if (modifyRef) appInstance.vault.offref(modifyRef);
      if (deleteRef) appInstance.vault.offref(deleteRef);
      if (renameRef) appInstance.vault.offref(renameRef);
      createRef = null;
      modifyRef = null;
      deleteRef = null;
      renameRef = null;
      cancelPendingInitialization = null;
      signalChoiceReady?.();
      signalChoiceReady = null;
      pendingChoiceReady = null;
      hideStorageChoice();
      clearStorageWarning();
    };

    const finish = (
      root: string,
      wasExisting: boolean,
      pendingMarker: boolean,
      allowIncompleteMarker: boolean,
    ): void => {
      if (settled) return;
      settled = true;
      setRootPath(root);
      existingInstallation = wasExisting;
      ambiguousStorage = false;
      clearStorageWarning();
      markerPending = pendingMarker;
      allowIncompleteMarkedStorage = allowIncompleteMarker;
      initialized = true;
      cleanup();
      resolve(wasExisting);
    };

    const cancel = (): void => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(false);
    };
    cancelPendingInitialization = cancel;

    const chooseMarker = async (candidateRoot: string): Promise<void> => {
      const candidates = await findStorageCandidates();
      if (settled) return;
      if (candidates.length !== 1 || candidates[0]?.root !== candidateRoot) {
        await scan();
        return;
      }
      finish(candidateRoot, true, false, true);
    };

    const chooseDefault = async (): Promise<void> => {
      const candidates = await findStorageCandidates();
      if (settled) return;
      if (candidates.length === 1) {
        const candidate = candidates[0]!;
        const hasData = await hasSyncableStorageData(candidate.root);
        if (settled) return;
        if (hasData) {
          finish(candidate.root, true, false, false);
        } else {
          // A marker may sync in while the user is choosing to create/adopt a
          // folder. Do not let that earlier choice bypass the sync-data check.
          showStorageChoice(
            t('storage.markerWaiting'),
            t('storage.useMarker'),
            () => chooseMarker(candidate.root),
          );
        }
        return;
      }
      if (candidates.length > 1) {
        showStorageWarning(t('storage.multipleMarkers'));
        return;
      }

      const existed = await appInstance.vault.adapter.exists(DEFAULT_ATLAS_VTT_DIR);
      if (settled) return;
      if (!existed) {
        try {
          await appInstance.vault.createFolder(DEFAULT_ATLAS_VTT_DIR);
        } catch (error: unknown) {
          if (!(await appInstance.vault.adapter.exists(DEFAULT_ATLAS_VTT_DIR))) throw error;
        }
      }
      const wasExisting = existed && await hasStorageData(DEFAULT_ATLAS_VTT_DIR);
      if (settled) return;
      const markersAfterFolderCreation = await findStorageCandidates();
      if (settled) return;
      if (markersAfterFolderCreation.length > 1) {
        ambiguousStorage = true;
        showStorageWarning(t('storage.multipleMarkers'));
        return;
      }
      if (markersAfterFolderCreation.length === 1) {
        const candidate = markersAfterFolderCreation[0]!;
        const hasData = await hasSyncableStorageData(candidate.root);
        if (settled) return;
        if (hasData) {
          finish(candidate.root, true, false, false);
        } else {
          // A marker arrived while the user was choosing a new folder. Do not
          // silently adopt it until its syncable library data has arrived.
          showStorageChoice(
            t('storage.markerWaiting'),
            t('storage.useMarker'),
            () => chooseMarker(candidate.root),
          );
        }
        return;
      }
      finish(DEFAULT_ATLAS_VTT_DIR, wasExisting, true, false);
    };

    const scan = async (): Promise<void> => {
      if (settled) return;
      if (scanning) {
        scanAgain = true;
        return;
      }
      scanning = true;
      try {
        const candidates = await findStorageCandidates();
        if (settled) return;
        if (candidates.length > 1) {
          ambiguousStorage = true;
          showStorageWarning(t('storage.multipleMarkers'));
          return;
        }
        ambiguousStorage = false;
        if (candidates.length === 1) {
          const candidate = candidates[0]!;
          const hasData = await hasSyncableStorageData(candidate.root);
          if (settled) return;
          if (hasData) {
            finish(candidate.root, true, false, false);
            return;
          }
          showStorageChoice(
            t('storage.markerWaiting'),
            t('storage.useMarker'),
            () => chooseMarker(candidate.root),
          );
          return;
        }

        const legacyFolderExists = await appInstance.vault.adapter.exists(DEFAULT_ATLAS_VTT_DIR);
        if (settled) return;
        showStorageChoice(
          legacyFolderExists ? t('storage.legacyPrompt') : t('storage.newPrompt'),
          legacyFolderExists ? t('storage.useExisting') : t('storage.createNew'),
          chooseDefault,
        );
      } catch (error: unknown) {
        console.error('[Atlas] Resolving the storage marker failed:', error);
        showStorageWarning(t('storage.invalidMarkerGeneric'));
      } finally {
        scanning = false;
        if (scanAgain && !settled) {
          scanAgain = false;
          void scan();
        }
      }
    };

    const isRelevant = (file: { path: string; name: string }): boolean =>
      file.name === STORAGE_MARKER ||
      file.name === 'library.json' ||
      file.name === 'assets-metadata.json' ||
      file.path === DEFAULT_ATLAS_VTT_DIR ||
      file.path.startsWith(`${DEFAULT_ATLAS_VTT_DIR}/`);

    const changed = (file: { path: string; name: string }): void => {
      if (isRelevant(file)) void scan();
    };

    createRef = appInstance.vault.on('create', changed);
    modifyRef = appInstance.vault.on('modify', changed);
    deleteRef = appInstance.vault.on('delete', changed);
    renameRef = appInstance.vault.on('rename', (file) => changed(file));

    void scan();
  });
}

/**
 * Resolves Atlas storage from its visible marker. A marker is trusted
 * automatically only after at least one library data file has arrived. If
 * this is a fresh vault or an old unmarked installation, the user chooses
 * whether to create or adopt the default folder.
 */
export interface ExplicitAtlasStorageChoice {
  root: string;
  /** The caller has deliberately chosen a marker-only folder while its data is pending. */
  allowIncompleteMarker?: boolean;
}

export function initializeAtlasStorage(appInstance: App, choice?: ExplicitAtlasStorageChoice): Promise<boolean> {
  if (initialized && app === appInstance) {
    return refreshAtlasStorageLocation().then((found) => {
      if (!found) throw new Error('Atlas storage folder is missing');
      return existingInstallation;
    });
  }
  if (initialization && app === appInstance) return initialization;

  if (app && app !== appInstance) cancelAtlasStorageInitialization();
  app = appInstance;
  initialized = false;
  markerPending = false;
  allowIncompleteMarkedStorage = false;
  existingInstallation = false;
  ambiguousStorage = false;
  clearStorageWarning();

  initialization = (async () => {
    if (!appInstance.workspace.layoutReady) {
      await new Promise<void>((ready) => appInstance.workspace.onLayoutReady(ready));
    }
    if (!choice) return waitForStorageSelection(appInstance);

    const candidates = await findStorageCandidates();
    if (candidates.length !== 1 || candidates[0]?.root !== choice.root) {
      if (candidates.length > 1) showStorageWarning(t('storage.multipleMarkers'));
      throw new Error('The explicitly selected Atlas storage folder could not be verified');
    }
    const hasData = await hasStorageData(choice.root);
    if (!hasData && !choice.allowIncompleteMarker) {
      throw new Error('The selected Atlas storage folder has no library data yet');
    }

    setRootPath(choice.root);
    existingInstallation = hasData;
    markerPending = false;
    allowIncompleteMarkedStorage = !hasData;
    initialized = true;
    return hasData;
  })().catch((error: unknown) => {
    initialization = null;
    throw error;
  });
  return initialization;
}

/** Waits for the startup resolver, including a marker that may still be syncing into the vault. */
export async function waitForAtlasStorage(): Promise<void> {
  if (initialization) await initialization;
  if (!initialized) throw new Error('Atlas storage location has not been resolved');
}

/** The resolved vault-relative location used by every Atlas storage path. */
export function getAtlasStorageRoot(): string {
  return rootPath;
}

/** Whether startup has safely resolved the current storage location. */
export function isAtlasStorageInitialized(): boolean {
  return initialized;
}

/** Whether a path names the marker that identifies Atlas storage. */
export function isAtlasStorageMarkerPath(path: string): boolean {
  return path.split('/').pop() === STORAGE_MARKER;
}

/**
 * Completes the explicit first-run choice. It is used by the persistent notice:
 * adopting an old unmarked folder and creating a new folder are both deliberate
 * actions, never inferred from a temporarily empty vault.
 */
export async function createDefaultAtlasStorage(): Promise<void> {
  if (!pendingStorageChoice) {
    if (pendingChoiceReady) await pendingChoiceReady;
    else if (initialization) await initialization;
  }
  // Already resolved automatically from a synced marker: nothing to choose.
  if (!pendingStorageChoice && initialized) return;
  if (!pendingStorageChoice) throw new Error('Atlas is not waiting for a default storage choice');
  await pendingStorageChoice();
}

/** Writes the marker only after the initial library has been loaded and saved. */
export async function ensureAtlasStorageMarker(): Promise<void> {
  if (!app) throw new Error('Atlas storage has not been initialized');

  const markerPath = markerPathFor(rootPath);
  if (await app.vault.adapter.exists(markerPath)) {
    const marker = await readMarker(markerPath);
    if (!marker) throw new Error('Atlas storage marker is unreadable');
    if (!(await hasSyncableStorageData(rootPath)) && !allowIncompleteMarkedStorage) {
      throw new Error('Atlas storage marker arrived before its syncable library data');
    }
    const hasData = await hasSyncableStorageData(rootPath);
    markerPending = false;
    if (hasData) allowIncompleteMarkedStorage = false;
    return;
  }

  if (!markerPending || !(await app.vault.adapter.exists(rootPath))) {
    throw new Error('Atlas storage marker is missing; refusing to create a replacement library');
  }

  // A synced marker may have arrived elsewhere while the initial library was
  // being loaded. Adopt it instead of creating a second marker for this vault.
  const candidates = await findStorageCandidates();
  if (candidates.length > 1) {
    ambiguousStorage = true;
    showStorageWarning(t('storage.multipleMarkers'));
    throw new Error('Multiple Atlas storage folders were found');
  }
  if (candidates.length === 1) {
    const candidate = candidates[0]!;
    if (markerPending && candidate.root !== rootPath) {
      showStorageWarning(t('storage.setupChanged'));
      throw new Error('A different Atlas storage folder appeared during setup; restart Atlas to use it');
    }
    if (!(await hasSyncableStorageData(candidate.root))) {
      throw new Error('Another Atlas storage marker has arrived; waiting for its library data');
    }
    setRootPath(candidate.root);
    markerPending = false;
    allowIncompleteMarkedStorage = false;
    return;
  }

  if (!(await hasSyncableStorageData(rootPath))) {
    throw new Error('Atlas library files have not been saved yet; refusing to publish its storage marker');
  }

  await app.vault.create(markerPath, JSON.stringify({ format: 'atlas-vtt-storage', version: 1 } satisfies StorageMarker, null, 2));
  markerPending = false;
  allowIncompleteMarkedStorage = false;
}

/**
 * Revalidates the marker before storage reads or writes. If the old folder
 * still exists after an external move, a marker elsewhere takes precedence.
 */
export async function refreshAtlasStorageLocation(forceScan = false): Promise<boolean> {
  if (!app) return false;
  // A later marker event makes any validation already in flight stale.
  if (forceScan) {
    markerScanRevision++;
    ambiguousStorage = true;
  }
  const validationRevision = markerScanRevision;
  const validationRootRevision = rootRevision;
  const validationRoot = rootPath;
  const isCurrent = (): boolean =>
    validationRevision === markerScanRevision && validationRootRevision === rootRevision;

  const currentMarkerPath = markerPathFor(validationRoot);
  if (!forceScan && !ambiguousStorage && await app.vault.adapter.exists(currentMarkerPath)) {
    if (!isCurrent()) return false;
    const marker = await readMarker(currentMarkerPath);
    if (!isCurrent() || ambiguousStorage) return false;
    if (!marker) {
      showStorageWarning(t('storage.invalidMarker', { path: currentMarkerPath }));
      return false;
    }
    const hasData = await hasSyncableStorageData(validationRoot);
    if (!isCurrent() || ambiguousStorage) return false;
    if (allowIncompleteMarkedStorage || hasData) {
      if (hasData) {
        markerPending = false;
        allowIncompleteMarkedStorage = false;
      }
      clearStorageWarning();
      return true;
    }
    if (markerPending) {
      showStorageWarning(t('storage.markerWaiting'));
      return false;
    }
    return false;
  }

  let candidates: StorageCandidate[];
  try {
    candidates = await findStorageCandidates();
  } catch {
    return false;
  }
  if (!isCurrent()) return false;

  if (candidates.length > 1) {
    ambiguousStorage = true;
    showStorageWarning(t('storage.multipleMarkers'));
    return false;
  }
  ambiguousStorage = false;

  if (candidates.length === 1) {
    const candidate = candidates[0]!;
    if (markerPending && candidate.root !== rootPath) {
      showStorageWarning(t('storage.setupChanged'));
      return false;
    }
    const hasData = await hasSyncableStorageData(candidate.root);
    if (!isCurrent() || ambiguousStorage) return false;
    if (hasData || allowIncompleteMarkedStorage) {
      setRootPath(candidate.root);
      clearStorageWarning();
      markerPending = false;
      if (hasData) allowIncompleteMarkedStorage = false;
      return true;
    }
    return false;
  }

  if (markerPending && await app.vault.adapter.exists(validationRoot)) {
    return isCurrent();
  }

  if (!isCurrent()) return false;
  showStorageWarning(t('storage.missing'));
  return false;
}

/** Updates the root when Obsidian renames the Atlas folder or one of its parents. */
export function followAtlasStorageRename(oldPath: string, newPath: string): boolean {
  if (rootPath !== oldPath && !rootPath.startsWith(`${oldPath}/`)) return false;
  const nextRoot = `${newPath}${rootPath.slice(oldPath.length)}`;
  if (!validRootPath(nextRoot)) {
    showStorageWarning(t('storage.hiddenFolder'));
    return false;
  }
  setRootPath(nextRoot);
  return true;
}

/** Cancels a startup prompt and its vault listeners when Atlas unloads. */
export function cancelAtlasStorageInitialization(): void {
  cancelPendingInitialization?.();
  initialization = null;
}
