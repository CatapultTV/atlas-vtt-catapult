import { describe, expect, it, vi } from 'vitest';
import { TFile } from 'obsidian';
import { AtlasView } from '../../src/app/atlas-view';
import { createTabMetaStore } from '../../src/app/stores/tabMetaStore';

vi.mock('../../src/app/services/ServiceManager', () => ({ ServiceManager: class {} }));
vi.mock('../../src/app/storeFactory', () => ({ createViewAtlasStore: vi.fn() }));
vi.mock('../../src/app/stores/history', () => ({
  getHistoryStore: () => undefined,
  runUntracked: (_store: unknown, update: () => void) => update(),
}));

describe('Atlas tabs when their containing folder moves', () => {
  it('keeps the current FileView file when Obsidian has not indexed the moved file yet', () => {
    const oldPath = 'atlas-vtt/collections/c/scenes/Cave.atlasmap';
    const oldFile = new TFile(oldPath);
    const tabs = createTabMetaStore();
    tabs.getState().addTab(oldPath, 'Cave');
    const context = {
      tabMetaStore: tabs,
      store: { getState: () => ({ retargetRenamedFolder: vi.fn() }) },
      currentMapFilePath: oldPath,
      file: oldFile,
      app: {
        vault: { getFileByPath: () => null },
        workspace: { requestSaveLayout: vi.fn() },
      },
    };
    Object.setPrototypeOf(context, AtlasView.prototype);

    AtlasView.prototype.handleFolderRenamed.call(context as unknown as AtlasView, 'atlas-vtt', 'Campaign/atlas-vtt');

    expect(context.file).toBe(oldFile);
    expect(context.currentMapFilePath).toBe('Campaign/atlas-vtt/collections/c/scenes/Cave.atlasmap');
  });

  it('retargets every affected scene tab and the active file without reopening the view', () => {
    const oldFolder = 'atlas-vtt';
    const newFolder = 'Campaign/atlas-vtt';
    const oldCavePath = `${oldFolder}/collections/c/scenes/Cave.atlasmap`;
    const oldTowerPath = `${oldFolder}/collections/c/scenes/Tower.atlasmap`;
    const newCave = new TFile(`${newFolder}/collections/c/scenes/Cave.atlasmap`);
    const newTowerPath = `${newFolder}/collections/c/scenes/Tower.atlasmap`;
    const unrelatedPath = 'atlas-vtt-backup/collections/c/scenes/Other.atlasmap';
    const tabs = createTabMetaStore();
    const caveId = tabs.getState().addTab(oldCavePath, 'Cave');
    tabs.getState().addTab(oldTowerPath, 'Tower', false);
    tabs.getState().addTab(unrelatedPath, 'Other', false);
    const retargetRenamedFolder = vi.fn();

    const context = {
      tabMetaStore: tabs,
      store: { getState: () => ({ retargetRenamedFolder }) },
      currentMapFilePath: oldCavePath,
      file: new TFile(oldCavePath),
      app: {
        vault: { getFileByPath: (path: string) => path === newCave.path ? newCave : path === newTowerPath ? new TFile(newTowerPath) : null },
        workspace: { requestSaveLayout: vi.fn() },
      },
    };
    Object.setPrototypeOf(context, AtlasView.prototype);

    AtlasView.prototype.handleFolderRenamed.call(context as unknown as AtlasView, oldFolder, newFolder);

    const updatedTabs = tabs.getState().tabs;
    expect(updatedTabs.find((tab) => tab.id === caveId)).toMatchObject({
      filePath: newCave.path,
      displayName: 'Cave',
    });
    expect(updatedTabs.find((tab) => tab.displayName === 'Tower')?.filePath).toBe(newTowerPath);
    expect(updatedTabs.find((tab) => tab.displayName === 'Other')?.filePath).toBe(unrelatedPath);
    expect(context.currentMapFilePath).toBe(newCave.path);
    expect(context.file).toBe(newCave);
    expect(retargetRenamedFolder).toHaveBeenCalledWith(oldFolder, newFolder);
    expect(context.app.workspace.requestSaveLayout).toHaveBeenCalledOnce();
  });
});
