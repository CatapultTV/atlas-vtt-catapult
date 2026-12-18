// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TFile, TFolder, type Plugin } from 'obsidian';
import { AssetService, type Asset } from '../../../src/app/services/AssetService';
import { ATLAS_VTT_DIR, setAtlasStoragePath } from '../../../src/app/services/assetPaths';
import { initializeAtlasStorage } from '../../../src/app/atlasStorageInit';
import { registerVaultSync } from '../../../src/app/plugin/vaultSync';
import { closeMapTab } from '../../../src/app/plugin/atlasLeaves';
import { createInMemoryApp, type InMemoryApp } from '../../mocks/inMemoryVault';

const { view } = vi.hoisted(() => ({
  view: { handleFileRenamed: vi.fn(), handleFolderRenamed: vi.fn() },
}));

vi.mock('../../../src/app/plugin/atlasLeaves', () => ({
  closeMapTab: vi.fn(),
  getLoadedAtlasView: vi.fn(() => view),
}));
vi.mock('../../../src/app/ui/notice', () => ({ showNotice: vi.fn() }));

const ROOT = 'atlas-vtt';
const AWAY = 'Games/atlas-vtt';
const COLLECTION = `${ROOT}/collections/Fen`;
const MAP_IMAGE = `${ROOT}/assets/cave.webp`;
const ART = `${COLLECTION}/tokens/hag.webp`;
const SCENE = `${COLLECTION}/scenes/Cave.atlasmap`;

const sceneFile = (): string => JSON.stringify({
  version: 4,
  state: {
    schema: 'atlas-vtt',
    version: 4,
    mapPath: SCENE,
    background: MAP_IMAGE,
    objects: { tokens: { t1: { id: 't1', imagePath: ART } }, pins: {} },
  },
}, null, 2);

interface Device extends InMemoryApp {
  assets: AssetService;
}

const isHidden = (path: string): boolean => path.split('/').some((part) => part.startsWith('.'));

/** Lets the rename handlers and the vault check they schedule finish. */
const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 80));

async function start(vault: InMemoryApp): Promise<Device> {
  AssetService.resetInstance();
  await initializeAtlasStorage(vault.app);
  const assets = AssetService.getInstance(vault.app);
  await assets.initialize();
  registerVaultSync({ app: vault.app, register: vi.fn(), registerEvent: vi.fn() } as unknown as Plugin);
  await settled();
  return { ...vault, assets };
}

async function restart(device: InMemoryApp): Promise<Device> {
  const vault = createInMemoryApp({ files: Object.fromEntries(device.files), folders: [...device.folders] });
  if (!device.folders.has(ROOT)) vault.folders.delete(ROOT);
  for (const [key, value] of device.localStorage) vault.app.saveLocalStorage(key, value);
  return start(vault);
}

/** A library with a collection, map, token and scene, plus a note outside Atlas' folder. */
async function library(): Promise<Device> {
  const device = await start(createInMemoryApp({ files: { [MAP_IMAGE]: 'IMG', 'Notes/Session 1.md': 'The cave' } }));
  const { app, assets } = device;
  await assets.createCollection('Fen');
  await assets.addAsset({ type: 'map', name: 'Cave', collection: 'Fen', tags: [], mapFilePath: MAP_IMAGE });
  await app.vault.create(ART, 'ART');
  await assets.addTokenAsset({ name: 'Bog hag', imagePath: ART, tags: ['hag'], collection: 'Fen' });
  await app.vault.create(SCENE, sceneFile());
  await assets.addAsset({ type: 'scene', name: 'Cave', collection: 'Fen', tags: [], data: { mapPath: SCENE } });
  await assets.getVaultId();
  await settled();
  return device;
}

async function moveInObsidian(vault: InMemoryApp, from: string, to: string): Promise<void> {
  const inside = [...vault.folders, ...vault.files.keys()]
    .filter((path) => path.startsWith(`${from}/`) && !isHidden(path))
    .sort();
  const folders = new Set([from, ...inside].filter((path) => vault.folders.has(path)));
  await vault.app.vault.adapter.rename(from, to);
  for (const path of [from, ...inside]) {
    const target = to + path.slice(from.length);
    vault.emit('rename', folders.has(path) ? new TFolder(target) : new TFile(target), path);
  }
  await settled();
}


async function assetsAt(device: Device): Promise<Asset[]> {
  return structuredClone(await device.assets.getAssets());
}

afterEach(() => {
  AssetService.resetInstance();
  setAtlasStoragePath(ROOT);
  vi.mocked(closeMapTab).mockClear();
  view.handleFileRenamed.mockClear();
  view.handleFolderRenamed.mockClear();
});

describe('moving Atlas storage within the vault', () => {
  it('creates the default folder structure for a first installation', async () => {
    const vault = createInMemoryApp();
    await vault.app.vault.adapter.rmdir(ROOT, true);

    await initializeAtlasStorage(vault.app);

    expect(vault.folders.has(ROOT)).toBe(true);
    expect(vault.folders.has(`${ROOT}/assets`)).toBe(true);
    expect(vault.folders.has(`${ROOT}/collections`)).toBe(true);
    expect(vault.localStorage.get('atlas-vtt:storage-path')).toBe(ROOT);
  });

  it('does not recreate storage folders when Obsidian temporarily cannot resolve their indexed paths', async () => {
    const device = await library();
    AssetService.resetInstance();

    const getAbstractFileByPath = vi.spyOn(device.app.vault, 'getAbstractFileByPath').mockImplementation((path: string) => {
      if ([ROOT, ROOT + '/assets', ROOT + '/collections'].includes(path)) return null;
      return null;
    });
    const createFolder = vi.spyOn(device.app.vault, 'createFolder');

    await AssetService.getInstance(device.app).initialize();

    expect(createFolder).not.toHaveBeenCalledWith(ROOT);
    expect(createFolder).not.toHaveBeenCalledWith(ROOT + '/assets');

    getAbstractFileByPath.mockRestore();
  });

  it('does not create a replacement root when a remembered folder is missing', async () => {
    const vault = createInMemoryApp();
    await vault.app.vault.adapter.rmdir(ROOT, true);
    vault.app.saveLocalStorage('atlas-vtt:storage-path', 'Old/atlas-vtt');

    const existed = await initializeAtlasStorage(vault.app);

    expect(existed).toBe(false);
    expect(vault.folders.has(ROOT)).toBe(false);
    expect(vault.folders.has('Old/atlas-vtt')).toBe(false);
  });

  it('updates the active storage path and keeps the library available without recreating the root folder', async () => {
    const device = await library();
    const before = await assetsAt(device);

    await moveInObsidian(device, ROOT, AWAY);

    expect(ATLAS_VTT_DIR).toBe(AWAY);
    expect(device.localStorage.get('atlas-vtt:storage-path')).toBe(AWAY);
    expect(device.folders.has(ROOT)).toBe(false);
    expect((await assetsAt(device)).map((asset) => asset.id)).toEqual(before.map((asset) => asset.id));
    expect((await device.assets.getAssets('Fen', 'map'))[0]).toMatchObject({ mapFilePath: `${AWAY}/assets/cave.webp` });
    expect((await device.assets.getAssets('Fen', 'token'))[0]).toMatchObject({ imagePath: `${AWAY}/collections/Fen/tokens/hag.webp` });
  });

  it('creates new collections only below the moved storage root', async () => {
    const device = await library();

    await moveInObsidian(device, ROOT, AWAY);
    await device.assets.createCollection('After Move');

    expect(device.folders.has(ROOT)).toBe(false);
    expect(device.folders.has(`${AWAY}/collections/After Move`)).toBe(true);
    expect([...device.folders].some((path) => path.startsWith(`${ROOT}/`))).toBe(false);
  });

  it('updates the open Atlas view in place rather than closing its scene', async () => {
    const device = await library();

    await moveInObsidian(device, ROOT, AWAY);

    // The storage-root event is handled as one operation. Child rename notifications
    // must not be replayed individually after that root move.
    expect(view.handleFolderRenamed).not.toHaveBeenCalled();
    expect(view.handleFileRenamed).not.toHaveBeenCalled();
    expect(closeMapTab).not.toHaveBeenCalled();
  });

  it('follows a parent folder moved after Atlas storage has already moved', async () => {
    const device = await library();
    await moveInObsidian(device, ROOT, AWAY);

    await moveInObsidian(device, 'Games', 'Archive/Games');

    expect(ATLAS_VTT_DIR).toBe('Archive/Games/atlas-vtt');
    expect(device.localStorage.get('atlas-vtt:storage-path')).toBe('Archive/Games/atlas-vtt');
    expect((await device.assets.getAssets('Fen', 'map'))[0]?.mapFilePath).toBe('Archive/Games/atlas-vtt/assets/cave.webp');
  });

  it('does not rediscover a missing remembered folder automatically on startup', async () => {
    const device = await library();
    await moveInObsidian(device, ROOT, AWAY);

    // Simulate reopening Obsidian with a stale last-known path but the moved folder present.
    const restarted = createInMemoryApp({ files: Object.fromEntries(device.files), folders: [...device.folders] });
    restarted.folders.delete(ROOT);
    restarted.app.saveLocalStorage('atlas-vtt:storage-path', ROOT);

    const available = await initializeAtlasStorage(restarted.app);

    expect(available).toBe(false);
    expect(ATLAS_VTT_DIR).toBe(ROOT);
    expect(restarted.folders.has(ROOT)).toBe(false);
    expect(restarted.folders.has(AWAY)).toBe(true);
    expect(restarted.localStorage.get('atlas-vtt:storage-path')).toBe(ROOT);
  });

  it('keeps paths outside Atlas unchanged when the storage folder moves', async () => {
    const device = await library();
    const noteBefore = device.files.get('Notes/Session 1.md');

    await moveInObsidian(device, ROOT, AWAY);

    expect(device.files.get('Notes/Session 1.md')).toBe(noteBefore);
  });
});
