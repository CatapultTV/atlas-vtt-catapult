// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TFolder } from 'obsidian';
import { AssetService } from '../../src/app/services/AssetService';
import { registerVaultSync } from '../../src/app/plugin/vaultSync';
import { getAtlasStorageRoot, initializeAtlasStorage } from '../../src/app/atlasStorageInit';
import { createInMemoryApp } from '../mocks/inMemoryVault';

vi.mock('../../src/app/plugin/atlasLeaves', () => ({
  closeMapTab: vi.fn(),
  getLoadedAtlasView: vi.fn(() => null),
}));

const ROOT = 'atlas-vtt';
const MARKER = JSON.stringify({ format: 'atlas-vtt-storage', version: 1 });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  vi.useRealTimers();
  AssetService.resetInstance();
});

describe('Atlas storage folder move events', () => {
  it('follows an Obsidian folder rename and schedules the vault reconciliation', async () => {
    const vault = createInMemoryApp({
      files: {
        [`${ROOT}/atlas-vtt-storage.json`]: MARKER,
        [`${ROOT}/library.json`]: '{}',
      },
    });
    expect(await initializeAtlasStorage(vault.app)).toBe(true);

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
    vault.emit('rename', new TFolder(movedRoot), ROOT);
    expect(getAtlasStorageRoot()).toBe(movedRoot);

    await vi.advanceTimersByTimeAsync(1500);
    await Promise.resolve();
    expect(reconcile).toHaveBeenCalled();
  });
});
