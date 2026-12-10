// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInMemoryApp } from '../mocks/inMemoryVault';

const DEFAULT_ROOT = 'atlas-vtt';
const MARKER_PATH = `${DEFAULT_ROOT}/atlas-vtt-storage.json`;
const MARKER = JSON.stringify({ format: 'atlas-vtt-storage', version: 1 });

async function loadStorage() {
  vi.resetModules();
  return import('../../src/app/atlasStorageInit');
}

afterEach(() => {
  vi.resetModules();
});

describe('Atlas storage location recovery', () => {
  it('only permits creating the default folder for a genuinely new installation', async () => {
    const vault = createInMemoryApp();
    vault.folders.delete(DEFAULT_ROOT);
    const storage = await loadStorage();

    await storage.initializeAtlasStorage(vault.app);
    expect(await storage.refreshAtlasStorageLocation()).toBe(true);
    expect(await vault.app.vault.adapter.exists(DEFAULT_ROOT)).toBe(false);

    await vault.app.vault.adapter.mkdir(DEFAULT_ROOT);
    await storage.ensureAtlasStorageMarker();
    expect(vault.files.get(MARKER_PATH)).toBeDefined();

    await vault.app.vault.adapter.rmdir(DEFAULT_ROOT, true);
    expect(await storage.refreshAtlasStorageLocation()).toBe(false);
    expect(await vault.app.vault.adapter.exists(DEFAULT_ROOT)).toBe(false);
  });

  it('waits for the marker after a known folder disappears, then follows its external move', async () => {
    const vault = createInMemoryApp({ files: { [`${DEFAULT_ROOT}/library.json`]: '{}' } });
    const storage = await loadStorage();

    await storage.initializeAtlasStorage(vault.app);
    expect(vault.files.get(MARKER_PATH)).toBeDefined();

    await vault.app.vault.adapter.rmdir(DEFAULT_ROOT, true);
    expect(await storage.refreshAtlasStorageLocation()).toBe(false);
    expect(await vault.app.vault.adapter.exists(DEFAULT_ROOT)).toBe(false);

    const movedRoot = 'Worlds/Current Campaign/Atlas Data';
    await vault.app.vault.create(`${movedRoot}/atlas-vtt-storage.json`, MARKER);
    expect(await storage.refreshAtlasStorageLocation()).toBe(true);
    expect(storage.getAtlasStorageRoot()).toBe(movedRoot);
  });
});
