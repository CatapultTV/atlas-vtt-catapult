import { debounce, TFile, TFolder, type App, type EventRef, type Plugin } from 'obsidian';
import { ATLAS_VTT_DIR, AssetService, type VaultReconciliation } from '../services/AssetService';
import { FileReferenceService } from '../services/FileReferenceService';
import { MapThumbnailService } from '../services/MapThumbnailService';
import type { PathMove } from '../services/renamedPaths';
import { stemOf } from '../services/vault-sync/recoveredIds';
import { LibraryFolderMoves } from '../services/vault-sync/libraryFolderMoves';
import { followLegacySnapshots, followSceneSnapshots } from '../snapshots/sceneSnapshotFolders';
import { adoptOrphanedSnapshots } from '../snapshots/orphanedSnapshots';
import { runInBackground } from '../utils/backgroundTask';
import { isLibraryFile } from '../services/library/libraryPaths';
import { EXTENSION_ATLASMAP, isScenePath } from '../utils/sceneFiles';
import { closeMapTab, getLoadedAtlasView } from './atlasLeaves';
import { presentedSceneOf } from '../services/presentedScene';
import { showNotice } from '../ui/notice';
import { t } from '../i18n';
import { ensureAtlasStorageAvailable, followAtlasStorageMove } from '../atlasStorageInit';

/**
 * How long the vault has to stay quiet before Atlas checks its index against
 * it. A rename outside Obsidian arrives as a deletion and a creation, often
 * of many files; the check has to see both halves to recognise the move.
 */
const SETTLE_MS = 1000;

/** The files of moved folders, each with the path it had before. */
function filesOfMovedFolders(app: App, folderMoves: readonly PathMove[]): PathMove[] {
  return folderMoves.flatMap(({ from, to }) => app.vault.getFiles()
    .filter((file) => file.path.startsWith(`${to}/`))
    .map((file) => ({ from: from + file.path.slice(to.length), to: file.path })));
}

/**
 * Keeps Atlas in line with the vault, whether a change came from Atlas, from
 * Obsidian's file explorer or from outside Obsidian (file manager, sync, git).
 * Renames Obsidian reports are followed at once. Everything else, and every
 * rename as a safety net, leads to a check of the index against the vault once
 * the vault is quiet, which also recognises moves made outside Obsidian.
 */
export function registerVaultSync(plugin: Plugin): void {
  const { app } = plugin;
  const assets = AssetService.getInstance(app);
  const fileReferences = new FileReferenceService(app);
  const sceneThumbnails = new MapThumbnailService(app);

  /** Moves that reach the rest of the vault's references; one pass for every file of a renamed folder. */
  let pendingMoves: PathMove[] = [];
  // Obsidian may emit rename events for every descendant after the storage root moves.
  // Those child events are already covered by the root move and must not be replayed as separate moves.
  let storageFolderMove: PathMove | null = null;
  const propagateMoves = (moves: readonly PathMove[]): Promise<void> => fileReferences.handleFilesMoved(moves);
  const flushMoves = (): void => {
    const moves = pendingMoves;
    pendingMoves = [];
    runInBackground(propagateMoves(moves), 'Updating references to moved files');
  };
  // Files deleted since the last check; a deleted map's thumbnail waits for it, since the map may have only moved.
  // Snapshots are never trashed here: a deletion may be another device's rename arriving in halves,
  // and a trash here would sync back to it. The device that deletes a scene trashes them.
  const deleted = new Set<string>();
  const deletedMaps = new Set<string>();
  const check = async (): Promise<void> => {
    const seen = new Set(deleted);
    const maps = [...deletedMaps];
    deleted.clear();
    deletedMaps.clear();
    await assets.initialize();
    const result = await assets.reconcileWithVault(seen);
    const moved = new Set([...result.fileMoves, ...filesOfMovedFolders(app, result.folderMoves)].map(({ from }) => from));
    for (const map of maps) {
      if (moved.has(map) || app.vault.getFileByPath(map)) continue;
      await sceneThumbnails.trashThumbnail(map);
      presentedSceneOf(app).mapDeleted(map);
    }
  };
  const scheduleCheck = debounce(() => runInBackground(check(), 'Checking Atlas files against the vault'), SETTLE_MS, true);
  plugin.register(() => scheduleCheck.cancel());
  plugin.register(() => assets.cancelScheduledChecks());

  /**
   * Snapshot folders follow their scenes: into the collection a scene moved to, and back to a scene
   * whose id changed. One pass at a time, since the start and a check may both ask; a failed pass is
   * reported by its caller and does not stop the next.
   */
  let following = Promise.resolve();
  const followScenesSnapshots = (): Promise<void> => {
    const pass = async (): Promise<void> => {
      const scenes = await assets.getAssets(undefined, 'scene');
      await followSceneSnapshots(app, scenes);
      await adoptOrphanedSnapshots(app, scenes);
    };
    following = following.then(pass, pass);
    return following;
  };

  /** Moves the check found reach the open map and every stored reference, like renames Obsidian reports. */
  const followReconciliation = async (result: VaultReconciliation): Promise<void> => {
    const moves = [...result.fileMoves, ...filesOfMovedFolders(app, result.folderMoves)];
    const view = getLoadedAtlasView(app);
    for (const { from, to } of moves) view?.handleFileRenamed(from, to, stemOf(to));
    for (const { from, to } of result.folderMoves) view?.handleFolderRenamed(from, to);
    if (moves.length > 0) await propagateMoves(moves);
    await fileReferences.followMovedFolders(result.folderMoves);
    await followScenesSnapshots();
    app.workspace.trigger('atlas-vtt:refresh-assets');
    if (result.folderMoves.length > 0) await getLoadedAtlasView(app)?.reloadAfterFolderMove();
  };

  // A folder move carries every file inside it; update the index and open views as one operation.
  const followFolderMove = async (from: string, to: string): Promise<void> => {
    const folderMove = { from, to };
    await fileReferences.handleFolderRenamed(from, to);
    const moves = filesOfMovedFolders(app, [folderMove]);
    if (moves.length > 0) await propagateMoves(moves);
    await fileReferences.followMovedFolders([folderMove]);
    await followScenesSnapshots();
    app.workspace.trigger('atlas-vtt:refresh-assets');
    await getLoadedAtlasView(app)?.reloadAfterFolderMove();
  };
  /** Applies a storage-path choice (vault scan or manual selection) to every open Atlas view. */
  const followStoragePathChange = async (oldPath: string, newPath: string): Promise<void> => {
    if (!oldPath || !newPath || oldPath === newPath) return;
    const folderMove = { from: oldPath, to: newPath };
    const moves = filesOfMovedFolders(app, [folderMove]);
    const views: Array<{ handleFolderRenamed: (from: string, to: string) => void; reloadAfterFolderMove?: () => Promise<void> }> = [];
    app.workspace.iterateAllLeaves((leaf) => {
      const view = leaf.view as typeof leaf.view & {
        handleFolderRenamed?: (from: string, to: string) => void;
        reloadAfterFolderMove?: () => Promise<void>;
      };
      if (typeof view.handleFolderRenamed !== 'function') return;
      view.handleFolderRenamed(oldPath, newPath);
      views.push(view as typeof views[number]);
    });
    await fileReferences.handleFolderRenamed(oldPath, newPath);
    if (moves.length > 0) await fileReferences.handleFilesMoved(moves);
    await fileReferences.followMovedFolders([folderMove]);
    await followScenesSnapshots();
    app.workspace.trigger('atlas-vtt:refresh-assets');
    for (const view of views) {
      if (view.reloadAfterFolderMove) await view.reloadAfterFolderMove();
    }
  };
  const onAtlasStoragePathChanged = app.workspace.on.bind(app.workspace) as unknown as (
    name: string,
    callback: (oldPath: string, newPath: string) => void,
  ) => EventRef;
  plugin.registerEvent(
    onAtlasStoragePathChanged.call(app.workspace, 'atlas-vtt:storage-path-changed', (oldPath, newPath) => {
      runInBackground(followStoragePathChange(oldPath, newPath), 'Following the selected Atlas storage folder');
    })
  );

  plugin.register(assets.onReconciled((result) => runInBackground(followReconciliation(result), 'Following files moved outside Atlas')));

  const libraryFolder = new LibraryFolderMoves();
  plugin.registerEvent(
    app.vault.on('rename', (file, oldPath) => {
      const isStorageDescendant = storageFolderMove
        && oldPath.startsWith(`${storageFolderMove.from}/`)
        && file.path.startsWith(`${storageFolderMove.to}/`);
      if (isStorageDescendant) return;
      if (storageFolderMove) storageFolderMove = null;
      const movedAtlasStorage = file instanceof TFolder && followAtlasStorageMove(app, oldPath, file.path);
      if (movedAtlasStorage) storageFolderMove = { from: oldPath, to: file.path };
      if (!movedAtlasStorage && libraryFolder.isLeaving(oldPath, file.path)) {
        // Atlas reads its library at its own place alone. Nothing follows a library that left, and nothing in it
        // is rewritten, so it is whole when the folder is back, also when Atlas does not see it come back.
        if (oldPath === ATLAS_VTT_DIR) showNotice(t('index.folderMoved', { folder: ATLAS_VTT_DIR, path: file.path }), 0);
        if (isScenePath(oldPath)) closeMapTab(app, oldPath);
      } else if (file instanceof TFolder) {
        // Storage moves are handled once for every open Atlas view by the storage-path event above.
        // Other folder moves keep the ordinary single-folder reconciliation path.
        if (!movedAtlasStorage) {
          getLoadedAtlasView(app)?.handleFolderRenamed(oldPath, file.path);
          runInBackground(followFolderMove(oldPath, file.path), 'Following a renamed folder');
        }
      } else if (file instanceof TFile) {
        // The open map first, so its next autosave cannot write the old paths back.
        getLoadedAtlasView(app)?.handleFileRenamed(oldPath, file.path, file.basename);
        // Obsidian reports every file of a renamed folder in the same task; one pass handles them all.
        if (pendingMoves.length === 0) queueMicrotask(flushMoves);
        pendingMoves.push({ from: oldPath, to: file.path });
        if (isScenePath(oldPath) && isScenePath(file.path)) runInBackground(followLegacySnapshots(app, oldPath, file.path), 'Moving the snapshots of a renamed map');
      }
      scheduleCheck();
    })
  );

  plugin.registerEvent(
    app.vault.on('delete', (file) => {
      if (file instanceof TFolder && (file.path === ATLAS_VTT_DIR || ATLAS_VTT_DIR.startsWith(`${file.path}/`))) {
        runInBackground(ensureAtlasStorageAvailable(app), 'Recovering the missing Atlas storage folder');
      }
      if (file instanceof TFile && file.extension === EXTENSION_ATLASMAP) {
        closeMapTab(app, file.path);
        deletedMaps.add(file.path);
      }
      deleted.add(file.path);
      scheduleCheck();
    })
  );

  // A sync tool rewrites library files in place: the check takes their new content into the index.
  plugin.registerEvent(
    app.vault.on('modify', (file) => {
      if (isLibraryFile(file.path)) scheduleCheck();
    })
  );

  // Obsidian reports every existing file as created while it loads the vault; only later creations are new.
  app.workspace.onLayoutReady(() => {
    // The first load checks the index against the vault, also when no map or asset manager opens.
    // A rebuilt scene takes its orphaned snapshots only once it has stood a while, which a later start finds.
    runInBackground(assets.initialize().then(followScenesSnapshots), 'Checking Atlas files against the vault');
    plugin.registerEvent(
      app.vault.on('create', (file) => {
        if (file.path.startsWith(`${ATLAS_VTT_DIR}/`) || isScenePath(file.path)) scheduleCheck();
      })
    );
  });
}
