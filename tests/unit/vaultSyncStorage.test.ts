// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TFile, TFolder } from 'obsidian';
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
  it('recovers an external move from marker delete/create events even while the old folder remains', async () => {
    const vault = createInMemoryApp({
      files: {
        [`${ROOT}/atlas-vtt-storage.json`]: MARKER,
        [`${ROOT}/library.json`]: '{}',
      },
    });
    expect(await initializeAtlasStorage(vault.app)).toBe(true);

    const assets = AssetService.getInstance(vault.app);
    await assets.initialize();
    registerVaultSync({
      app: vault.app,
      register: vi.fn(),
      registerEvent: vi.fn(),
    } as never);

    const movedRoot = 'Worlds/Current Campaign/Atlas Data';
    const newMarker = `${movedRoot}/atlas-vtt-storage.json`;
    await vault.app.vault.adapter.write(newMarker, MARKER);
    await vault.app.vault.adapter.write(`${movedRoot}/library.json`, '{}');
    vault.emit('create', new TFile(newMarker));

    // Both markers exist briefly; Atlas must not choose the copy yet.
    await Promise.resolve();
    expect(getAtlasStorageRoot()).toBe(ROOT);

    await vault.app.vault.adapter.remove(`${ROOT}/atlas-vtt-storage.json`);
    await vault.app.vault.adapter.remove(`${ROOT}/library.json`);
    vault.emit('delete', new TFile(`${ROOT}/atlas-vtt-storage.json`));

    await vi.waitFor(() => expect(getAtlasStorageRoot()).toBe(movedRoot));
    expect(await vault.app.vault.adapter.exists(ROOT)).toBe(true);
  });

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
