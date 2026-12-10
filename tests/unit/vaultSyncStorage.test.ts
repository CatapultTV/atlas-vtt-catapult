// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInMemoryApp } from '../mocks/inMemoryVault';

vi.mock('../../src/app/plugin/atlasLeaves', () => ({
  closeMapTab: vi.fn(),
  getLoadedAtlasView: vi.fn(() => null),
}));

const ROOT = 'atlas-vtt';
const MARKER = JSON.stringify({ format: 'atlas-vtt-storage', version: 1 });

async function loadModules() {
  vi.resetModules();
  const obsidian = await import('obsidian');
  const storage = await import('../../src/app/atlasStorageInit');
  const { AssetService } = await import('../../src/app/services/AssetService');
  const { registerVaultSync } = await import('../../src/app/plugin/vaultSync');
  return { obsidian, storage, AssetService, registerVaultSync };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(async () => {
  vi.useRealTimers();
  vi.resetModules();
});

describe('Atlas storage folder move events', () => {
  it('follows an Obsidian folder rename and schedules the vault reconciliation', async () => {
    const vault = createInMemoryApp({
      files: {
        [`${ROOT}/atlas-vtt-storage.json`]: MARKER,
        [`${ROOT}/library.json`]: '{}',
      },
    });
    const { obsidian, storage, AssetService, registerVaultSync } = await loadModules();
    expect(await storage.initializeAtlasStorage(vault.app)).toBe(true);

    const assets = AssetService.getInstance(vault.app);
    await assets.initialize();
    const reconcile = vi.spyOn(assets, 'reconcileWithVault');
    registerVaultSync({
      app: vault.app,
      register: vi.fn(),
      registerEvent: vi.fn(),
    } as never);

    const movedRoot = 'Worlds/Current Campaign/Atlas Data';
    await vault.app.vault.adapter.rename(ROOT, movedRoot);
    vault.emit('rename', new obsidian.TFolder(movedRoot), ROOT);
    expect(storage.getAtlasStorageRoot()).toBe(movedRoot);

    await vi.advanceTimersByTimeAsync(1500);
    await Promise.resolve();
    expect(reconcile).toHaveBeenCalled();
  });
});
