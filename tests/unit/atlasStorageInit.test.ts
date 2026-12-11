// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInMemoryApp } from '../mocks/inMemoryVault';

const DEFAULT_ROOT = 'atlas-vtt';

async function loadStorage() {
  vi.resetModules();
  return import('../../src/app/atlasStorageInit');
}

afterEach(() => vi.resetModules());

describe('Atlas storage discovery', () => {
  it('discovers a legacy Atlas folder without a marker file', async () => {
    const vault = createInMemoryApp({ files: { 'atlas-vtt/library.json': '{}' } });
    const storage = await loadStorage();

    expect(await storage.initializeAtlasStorage(vault.app)).toBe(true);
    expect(storage.getAtlasStorageRoot()).toBe(DEFAULT_ROOT);
    expect(vault.app.vault.getFiles).not.toHaveBeenCalled();
    expect(vault.files.has('atlas-vtt/atlas-vtt-storage.json')).toBe(false);
  });

  it('chooses the valid Atlas folder closest to the vault root', async () => {
    const vault = createInMemoryApp({ files: {
      'Campaigns/One/atlas-vtt/library.json': '{}',
      'Worlds/Current/Atlas Data/library.json': '{}',
      'atlas-vtt/library.json': '{}',
    } });
    const storage = await loadStorage();

    await storage.initializeAtlasStorage(vault.app);
    expect(storage.getAtlasStorageRoot()).toBe('atlas-vtt');
  });

  it('uses a stable alphabetical tie-breaker for equally deep candidates', async () => {
    const vault = createInMemoryApp({ files: {
      'Worlds/Beta/Atlas Data/library.json': '{}',
      'Worlds/Alpha/Atlas Data/library.json': '{}',
    } });
    const storage = await loadStorage();

    await storage.initializeAtlasStorage(vault.app);
    expect(storage.getAtlasStorageRoot()).toBe('Worlds/Alpha/Atlas Data');
  });

  it('recognises older installations that only have the hidden metadata cache', async () => {
    const vault = createInMemoryApp({ files: {
      'Campaign/atlas-vtt/.atlas-data/assets-metadata.json': '{}',
    } });
    const storage = await loadStorage();

    await storage.initializeAtlasStorage(vault.app);
    expect(storage.getAtlasStorageRoot()).toBe('Campaign/atlas-vtt');
  });

  it('allows the user to override automatic discovery with a valid manual path', async () => {
    const vault = createInMemoryApp({ files: {
      'atlas-vtt/library.json': '{}',
      'Campaign/Atlas Data/library.json': '{}',
    } });
    const storage = await loadStorage();

    await storage.initializeAtlasStorage(vault.app);
    await storage.setManualAtlasStorageRoot('Campaign/Atlas Data');
    expect(storage.getAtlasStorageRoot()).toBe('Campaign/Atlas Data');
    expect(vault.localStorage.get('atlas-vtt:manual-storage-root')).toBe('Campaign/Atlas Data');
  });

  it('performs a fresh discovery when automatic storage is selected', async () => {
    const vault = createInMemoryApp({ files: {
      'atlas-vtt/library.json': '{}',
      '00-Atlas/library.json': '{}',
      'Campaign/Manual/library.json': '{}',
    } });
    const storage = await loadStorage();

    await storage.initializeAtlasStorage(vault.app);
    await storage.setManualAtlasStorageRoot('Campaign/Manual');
    await storage.useAutomaticAtlasStorage();

    expect(storage.getAtlasStorageRoot()).toBe('00-Atlas');
    expect(vault.localStorage.get('atlas-vtt:manual-storage-root')).toBeUndefined();
  });

  it('rejects absolute, hidden, traversal and non-Atlas paths', async () => {
    const vault = createInMemoryApp({ files: { 'atlas-vtt/library.json': '{}' } });
    const storage = await loadStorage();
    await storage.initializeAtlasStorage(vault.app);

    await expect(storage.setManualAtlasStorageRoot('../outside')).rejects.toThrow();
    await expect(storage.setManualAtlasStorageRoot('/outside')).rejects.toThrow();
    await expect(storage.setManualAtlasStorageRoot('.hidden/atlas-vtt')).rejects.toThrow();
    await expect(storage.setManualAtlasStorageRoot('Other Folder')).rejects.toThrow();
  });

  it('follows a folder rename and updates a manual override', async () => {
    const vault = createInMemoryApp({ files: { 'atlas-vtt/library.json': '{}' } });
    const storage = await loadStorage();
    await storage.initializeAtlasStorage(vault.app);
    await storage.setManualAtlasStorageRoot('atlas-vtt');

    expect(storage.followAtlasStorageRename('atlas-vtt', 'Campaign/Atlas Data')).toBe(true);
    expect(storage.getAtlasStorageRoot()).toBe('Campaign/Atlas Data');
    expect(vault.localStorage.get('atlas-vtt:manual-storage-root')).toBe('Campaign/Atlas Data');
  });

  it('updates a stale manual path after an externally moved folder is rediscovered', async () => {
    const vault = createInMemoryApp({ files: { 'atlas-vtt/library.json': '{}' } });
    const storage = await loadStorage();
    await storage.initializeAtlasStorage(vault.app);
    await storage.setManualAtlasStorageRoot('atlas-vtt');
    await vault.app.vault.adapter.rename('atlas-vtt', 'Campaign/atlas-vtt');

    expect(await storage.refreshAtlasStorageLocation()).toBe(true);
    expect(storage.getAtlasStorageRoot()).toBe('Campaign/atlas-vtt');
    expect(vault.localStorage.get('atlas-vtt:manual-storage-root')).toBe('Campaign/atlas-vtt');
  });

  it('cancels startup while waiting for Obsidian layout readiness', async () => {
    const vault = createInMemoryApp();
    vault.app.workspace.layoutReady = false;
    vault.app.workspace.onLayoutReady = vi.fn();
    const storage = await loadStorage();

    const initialization = storage.initializeAtlasStorage(vault.app);
    storage.cancelAtlasStorageInitialization();
    await expect(initialization).resolves.toBe(false);
    expect(storage.isAtlasStorageInitialized()).toBe(false);
  });

  it('keeps an empty first-run folder valid without rescanning the vault on refresh', async () => {
    const vault = createInMemoryApp();
    const storage = await loadStorage();

    expect(await storage.initializeAtlasStorage(vault.app)).toBe(false);
    const scansAfterInitialization = vi.mocked(vault.app.vault.getFiles).mock.calls.length;

    expect(await storage.refreshAtlasStorageLocation()).toBe(true);
    expect(vi.mocked(vault.app.vault.getFiles).mock.calls).toHaveLength(scansAfterInitialization);
    expect(storage.getAtlasStorageRoot()).toBe(DEFAULT_ROOT);
  });

  it('rediscovers the library after its folder is moved outside Obsidian', async () => {
    const vault = createInMemoryApp({ files: { 'atlas-vtt/library.json': '{}' } });
    const storage = await loadStorage();

    await storage.initializeAtlasStorage(vault.app);
    await vault.app.vault.adapter.rename('atlas-vtt', 'Campaign/atlas-vtt');

    expect(await storage.refreshAtlasStorageLocation()).toBe(true);
    expect(storage.getAtlasStorageRoot()).toBe('Campaign/atlas-vtt');
  });

  it('keeps the last known root during a temporary gap while a moved library syncs', async () => {
    const vault = createInMemoryApp({ files: { 'atlas-vtt/library.json': '{}' } });
    const storage = await loadStorage();

    await storage.initializeAtlasStorage(vault.app);
    await vault.app.vault.adapter.rename('atlas-vtt', 'Campaign/atlas-vtt');
    storage.followAtlasStorageRename('atlas-vtt', 'Campaign/atlas-vtt');
    await vault.app.vault.adapter.remove('Campaign/atlas-vtt/library.json');

    expect(await storage.refreshAtlasStorageLocation()).toBe(false);
    expect(storage.isAtlasStorageInitialized()).toBe(true);
    expect(storage.getAtlasStorageRoot()).toBe('Campaign/atlas-vtt');
    expect(await vault.app.vault.adapter.exists(DEFAULT_ROOT)).toBe(false);
  });

  it('creates the default folder only when no Atlas library can be discovered', async () => {
    const vault = createInMemoryApp();
    const storage = await loadStorage();

    expect(await storage.initializeAtlasStorage(vault.app)).toBe(false);
    expect(await vault.app.vault.adapter.exists(DEFAULT_ROOT)).toBe(true);
    expect(storage.getAtlasStorageRoot()).toBe(DEFAULT_ROOT);
  });
});
