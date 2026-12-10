// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TFile } from 'obsidian';
import { createInMemoryApp } from '../mocks/inMemoryVault';

const DEFAULT_ROOT = 'atlas-vtt';
const MARKER = JSON.stringify({ format: 'atlas-vtt-storage', version: 1 });

async function loadStorage() {
  vi.resetModules();
  return import('../../src/app/atlasStorageInit');
}

afterEach(() => {
  vi.doUnmock('../../src/app/ui/notice');
  vi.resetModules();
});

describe('Atlas storage location recovery', () => {
  it('discards a marker check that became stale while a duplicate marker was appearing', async () => {
    const vault = createInMemoryApp({
      files: {
        [MARKER_PATH]: MARKER,
        [`${DEFAULT_ROOT}/library.json`]: '{}',
      },
    });
    const storage = await loadStorage();
    await storage.initializeAtlasStorage(vault.app);

    let started!: () => void;
    let release!: () => void;
    const readStarted = new Promise<void>((resolve) => { started = resolve; });
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const read = vi.spyOn(vault.app.vault.adapter, 'read');
    const originalRead = read.getMockImplementation()!;
    read.mockImplementationOnce(async (path: string) => {
      started();
      await gate;
      return originalRead(path);
    });

    const oldValidation = storage.refreshAtlasStorageLocation();
    await readStarted;

    const duplicateRoot = 'Worlds/Second Campaign/Atlas Data';
    await vault.app.vault.adapter.write(`${duplicateRoot}/atlas-vtt-storage.json`, MARKER);
    await vault.app.vault.adapter.write(`${duplicateRoot}/library.json`, '{}');
    const duplicateCheck = storage.refreshAtlasStorageLocation(true);
    await expect(duplicateCheck).resolves.toBe(false);

    release();
    await expect(oldValidation).resolves.toBe(false);
    expect(storage.getAtlasStorageRoot()).toBe(DEFAULT_ROOT);
    read.mockRestore();
  });

  it('cancels startup while waiting for Obsidian layout readiness', async () => {
    const vault = createInMemoryApp();
    const storage = await loadStorage();
    let layoutReady!: () => void;
    vault.app.workspace.layoutReady = false;
    vault.app.workspace.onLayoutReady = vi.fn((callback: () => void) => { layoutReady = callback; });
    const initialization = storage.initializeAtlasStorage(vault.app);
    storage.cancelAtlasStorageInitialization();
    await expect(initialization).resolves.toBe(false);
    layoutReady();
    await Promise.resolve();
    expect(vault.app.vault.on).not.toHaveBeenCalled();
    expect(storage.isAtlasStorageInitialized()).toBe(false);
  });

  it('does not transfer an incomplete-marker approval to a different library', async () => {
    const firstRoot = 'Campaigns/First/Atlas Data';
    const secondRoot = 'Campaigns/Second/Atlas Data';
    const vault = createInMemoryApp({ files: { [firstRoot + '/atlas-vtt-storage.json']: MARKER } });
    const storage = await loadStorage();
    await storage.initializeAtlasStorage(vault.app, { root: firstRoot, allowIncompleteMarker: true });
    await vault.app.vault.adapter.remove(firstRoot + '/atlas-vtt-storage.json');
    await vault.app.vault.adapter.write(secondRoot + '/atlas-vtt-storage.json', MARKER);
    expect(await storage.refreshAtlasStorageLocation(true)).toBe(false);
    expect(storage.getAtlasStorageRoot()).toBe(firstRoot);
  });

  it('refreshes the storage choice when an incomplete marker candidate changes', async () => {
    const actions: Array<() => void> = [];
    vi.doMock('../../src/app/ui/notice', () => ({
      showNotice: vi.fn(() => ({ hide: vi.fn() })),
      showNoticeWithAction: vi.fn((_message: string, _label: string, action: () => void) => { actions.push(action); return { hide: vi.fn() }; }),
    }));
    const firstRoot = 'Campaigns/First/Atlas Data';
    const secondRoot = 'Campaigns/Second/Atlas Data';
    const vault = createInMemoryApp({ files: { [firstRoot + '/atlas-vtt-storage.json']: MARKER } });
    const storage = await loadStorage();
    const initialization = storage.initializeAtlasStorage(vault.app);
    await vi.waitFor(() => expect(actions).toHaveLength(1));
    await vault.app.vault.adapter.remove(firstRoot + '/atlas-vtt-storage.json');
    await vault.app.vault.adapter.write(secondRoot + '/atlas-vtt-storage.json', MARKER);
    vault.emit('create', new TFile(secondRoot + '/atlas-vtt-storage.json'));
    await vi.waitFor(() => expect(actions).toHaveLength(2));
    actions[1]!();
    await expect(initialization).resolves.toBe(true);
    expect(storage.getAtlasStorageRoot()).toBe(secondRoot);
  });

  it('does not publish a marker at the old path if the folder moves during validation', async () => {
    const vault = createInMemoryApp();
    vault.folders.delete(DEFAULT_ROOT);
    const storage = await loadStorage();
    const initialization = storage.initializeAtlasStorage(vault.app);
    await Promise.resolve(); await Promise.resolve();
    await storage.createDefaultAtlasStorage(); await initialization;
    await vault.app.vault.adapter.write(DEFAULT_ROOT + '/library.json', '{}');
    let statStarted!: () => void; let releaseStat!: () => void;
    const started = new Promise<void>((resolve) => { statStarted = resolve; });
    const gate = new Promise<void>((resolve) => { releaseStat = resolve; });
    const stat = vi.spyOn(vault.app.vault.adapter, 'stat');
    const originalStat = stat.getMockImplementation()!;
    stat.mockImplementationOnce(async (path: string) => {
      if (path === DEFAULT_ROOT + '/library.json') { statStarted(); await gate; }
      return originalStat(path);
    });
    const markerCreation = storage.ensureAtlasStorageMarker();
    await started;
    const movedRoot = 'Campaigns/Moved/Atlas Data';
    await vault.app.vault.adapter.rename(DEFAULT_ROOT, movedRoot);
    storage.followAtlasStorageRename(DEFAULT_ROOT, movedRoot);
    releaseStat();
    await expect(markerCreation).rejects.toThrow('storage location changed during marker creation');
    expect(vault.files.has(DEFAULT_ROOT + '/atlas-vtt-storage.json')).toBe(false);
    expect(vault.files.has(movedRoot + '/atlas-vtt-storage.json')).toBe(false);
    stat.mockRestore();
  });

  it('does not create a library automatically in a vault with no marker', async () => {
    const vault = createInMemoryApp();
    vault.folders.delete(DEFAULT_ROOT);
    const storage = await loadStorage();

    const initialization = storage.initializeAtlasStorage(vault.app);
    await Promise.resolve();
    await Promise.resolve();

    expect(await vault.app.vault.adapter.exists(DEFAULT_ROOT)).toBe(false);
    expect(vault.app.vault.adapter.list).not.toHaveBeenCalled();

    await storage.createDefaultAtlasStorage();
    expect(await initialization).toBe(false);
    expect(storage.getAtlasStorageRoot()).toBe(DEFAULT_ROOT);
    expect(await vault.app.vault.adapter.exists(`${DEFAULT_ROOT}/atlas-vtt-storage.json`)).toBe(false);
    await expect(storage.ensureAtlasStorageMarker()).rejects.toThrow('Atlas library files have not been saved yet');

    await vault.app.vault.adapter.write(`${DEFAULT_ROOT}/library.json`, '{}');
    await storage.ensureAtlasStorageMarker();
    expect(JSON.parse(vault.files.get(`${DEFAULT_ROOT}/atlas-vtt-storage.json`) ?? '{}')).toEqual({
      format: 'atlas-vtt-storage',
      version: 1,
    });
  });

  it('adopts an unmarked legacy folder only after an explicit choice', async () => {
    const legacyIndex = `${DEFAULT_ROOT}/assets-metadata.json`;
    const vault = createInMemoryApp({ files: { [legacyIndex]: '{}' } });
    const storage = await loadStorage();

    const initialization = storage.initializeAtlasStorage(vault.app);
    await Promise.resolve();
    await Promise.resolve();
    expect(vault.files.has(`${DEFAULT_ROOT}/atlas-vtt-storage.json`)).toBe(false);

    await storage.createDefaultAtlasStorage();
    expect(await initialization).toBe(true);
    expect(storage.getAtlasStorageRoot()).toBe(DEFAULT_ROOT);

    await vault.app.vault.adapter.write(`${DEFAULT_ROOT}/library.json`, '{}');
    await storage.ensureAtlasStorageMarker();
    expect(vault.files.has(`${DEFAULT_ROOT}/atlas-vtt-storage.json`)).toBe(true);
  });

  it('publishes the marker only after the first library file has been written', async () => {
    const vault = createInMemoryApp();
    vault.folders.delete(DEFAULT_ROOT);
    const storage = await loadStorage();
    const { AssetService } = await import('../../src/app/services/AssetService');

    const initialization = storage.initializeAtlasStorage(vault.app);
    await Promise.resolve();
    await Promise.resolve();
    await storage.createDefaultAtlasStorage();
    await initialization;

    const assets = AssetService.getInstance(vault.app);
    await assets.initialize();

    expect(vault.files.has(`${DEFAULT_ROOT}/library.json`)).toBe(true);
    expect(vault.files.has(`${DEFAULT_ROOT}/atlas-vtt-storage.json`)).toBe(true);
    AssetService.resetInstance();
  });

  it('waits for both the marker and library data when sync delivers them separately', async () => {
    const vault = createInMemoryApp();
    vault.folders.delete(DEFAULT_ROOT);
    const storage = await loadStorage();
    const initialization = storage.initializeAtlasStorage(vault.app);
    await Promise.resolve();
    await Promise.resolve();

    const syncedRoot = 'Worlds/Current Campaign/Atlas Data';
    const markerPath = `${syncedRoot}/atlas-vtt-storage.json`;
    await vault.app.vault.create(markerPath, MARKER);
    vault.emit('create', new TFile(markerPath));
    await Promise.resolve();
    await Promise.resolve();

    let settled = false;
    void initialization.then(() => { settled = true; });
    await Promise.resolve();
    expect(settled).toBe(false);

    await vault.app.vault.create(`${syncedRoot}/library.json`, '{}');
    vault.emit('create', new TFile(`${syncedRoot}/library.json`));
    expect(await initialization).toBe(true);
    expect(storage.getAtlasStorageRoot()).toBe(syncedRoot);
  });

  it('does not switch to another synced library after a new-folder choice has begun', async () => {
    const vault = createInMemoryApp();
    vault.folders.delete(DEFAULT_ROOT);
    const storage = await loadStorage();
    const initialization = storage.initializeAtlasStorage(vault.app);
    await Promise.resolve();
    await Promise.resolve();
    await storage.createDefaultAtlasStorage();
    await initialization;

    const movedRoot = 'Worlds/Existing Campaign/Atlas Data';
    await vault.app.vault.adapter.write(`${movedRoot}/atlas-vtt-storage.json`, MARKER);
    await vault.app.vault.adapter.write(`${movedRoot}/library.json`, '{}');

    expect(await storage.refreshAtlasStorageLocation(true)).toBe(false);
    expect(storage.getAtlasStorageRoot()).toBe(DEFAULT_ROOT);
    await expect(storage.ensureAtlasStorageMarker()).rejects.toThrow('restart Atlas to use it');
  });

  it('follows an explicitly accepted marker-only folder when it moves before its data arrives', async () => {
    const vault = createInMemoryApp({
      files: { [`${DEFAULT_ROOT}/atlas-vtt-storage.json`]: MARKER },
    });
    const storage = await loadStorage();

    expect(await storage.initializeAtlasStorage(vault.app, {
      root: DEFAULT_ROOT,
      allowIncompleteMarker: true,
    })).toBe(false);

    const movedRoot = 'Worlds/Current Campaign/Atlas Data';
    await vault.app.vault.adapter.rename(DEFAULT_ROOT, movedRoot);
    expect(await storage.refreshAtlasStorageLocation(true)).toBe(true);
    expect(storage.getAtlasStorageRoot()).toBe(movedRoot);
  });

  it('stops accepting marker-only storage after its data arrives and later disappears', async () => {
    const vault = createInMemoryApp({
      files: { [`${DEFAULT_ROOT}/atlas-vtt-storage.json`]: MARKER },
    });
    const storage = await loadStorage();

    expect(await storage.initializeAtlasStorage(vault.app, {
      root: DEFAULT_ROOT,
      allowIncompleteMarker: true,
    })).toBe(false);
    expect(await storage.refreshAtlasStorageLocation()).toBe(true);

    await vault.app.vault.adapter.write(`${DEFAULT_ROOT}/library.json`, '{}');
    expect(await storage.refreshAtlasStorageLocation()).toBe(true);

    await vault.app.vault.adapter.remove(`${DEFAULT_ROOT}/library.json`);
    expect(await storage.refreshAtlasStorageLocation()).toBe(false);
  });

  it('validates the current marker without enumerating every vault file on routine checks', async () => {
    const vault = createInMemoryApp({
      files: {
        [`${DEFAULT_ROOT}/atlas-vtt-storage.json`]: MARKER,
        [`${DEFAULT_ROOT}/library.json`]: '{}',
      },
    });
    const storage = await loadStorage();

    await storage.initializeAtlasStorage(vault.app);
    vi.mocked(vault.app.vault.getFiles).mockClear();

    expect(await storage.refreshAtlasStorageLocation()).toBe(true);
    expect(vault.app.vault.getFiles).not.toHaveBeenCalled();
  });

  it('blocks writes while duplicate markers coexist, then follows the remaining marker', async () => {
    const vault = createInMemoryApp({
      files: {
        [`${DEFAULT_ROOT}/atlas-vtt-storage.json`]: MARKER,
        [`${DEFAULT_ROOT}/library.json`]: '{}',
      },
    });
    const storage = await loadStorage();
    await storage.initializeAtlasStorage(vault.app);

    const movedRoot = 'Campaigns/Dragon Coast/Atlas Data';
    await vault.app.vault.adapter.write(`${movedRoot}/atlas-vtt-storage.json`, MARKER);
    await vault.app.vault.adapter.write(`${movedRoot}/library.json`, '{}');

    expect(await storage.refreshAtlasStorageLocation(true)).toBe(false);
    await vault.app.vault.adapter.remove(`${DEFAULT_ROOT}/atlas-vtt-storage.json`);
    await vault.app.vault.adapter.remove(`${DEFAULT_ROOT}/library.json`);

    expect(await storage.refreshAtlasStorageLocation(true)).toBe(true);
    expect(storage.getAtlasStorageRoot()).toBe(movedRoot);
  });

  it('finds the new marker even while the old folder still exists', async () => {
    const vault = createInMemoryApp({
      files: {
        [`${DEFAULT_ROOT}/atlas-vtt-storage.json`]: MARKER,
        [`${DEFAULT_ROOT}/library.json`]: '{}',
      },
    });
    const storage = await loadStorage();

    expect(await storage.initializeAtlasStorage(vault.app)).toBe(true);
    const movedRoot = 'Worlds/Current Campaign/Atlas Data';
    await vault.app.vault.adapter.remove(`${DEFAULT_ROOT}/atlas-vtt-storage.json`);
    await vault.app.vault.adapter.remove(`${DEFAULT_ROOT}/library.json`);
    await vault.app.vault.adapter.write(`${movedRoot}/atlas-vtt-storage.json`, MARKER);
    await vault.app.vault.adapter.write(`${movedRoot}/library.json`, '{}');

    expect(await vault.app.vault.adapter.exists(DEFAULT_ROOT)).toBe(true);
    expect(await storage.refreshAtlasStorageLocation()).toBe(true);
    expect(storage.getAtlasStorageRoot()).toBe(movedRoot);
  });

  it('resolves a marker that arrives through a vault create event', async () => {
    const vault = createInMemoryApp();
    vault.folders.delete(DEFAULT_ROOT);
    const storage = await loadStorage();
    const initialization = storage.initializeAtlasStorage(vault.app);
    await Promise.resolve();
    await Promise.resolve();

    const syncedRoot = 'Campaigns/Dragon Coast/Atlas Data';
    const markerPath = `${syncedRoot}/atlas-vtt-storage.json`;
    await vault.app.vault.create(markerPath, MARKER);
    vault.emit('create', new TFile(markerPath));
    await vault.app.vault.create(`${syncedRoot}/library.json`, '{}');
    vault.emit('create', new TFile(`${syncedRoot}/library.json`));

    expect(await initialization).toBe(true);
    expect(storage.getAtlasStorageRoot()).toBe(syncedRoot);
  });
});
