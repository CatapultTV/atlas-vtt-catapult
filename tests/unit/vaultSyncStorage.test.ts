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
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  vi.useRealTimers();
  AssetService.resetInstance();
});

describe('Atlas storage folder move events', () => {
  it('recovers an external move from library delete/create events after the old folder disappears', async () => {
    const vault = createInMemoryApp({
      files: {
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
    const newLibrary = `${movedRoot}/library.json`;
    await vault.app.vault.adapter.write(newLibrary, '{}');
    vault.emit('create', new TFile(newLibrary));

    // Both library files exist briefly; Atlas waits until the old copy disappears.
    await Promise.resolve();
    expect(getAtlasStorageRoot()).toBe(ROOT);

    await vault.app.vault.adapter.remove(`${ROOT}/library.json`);
    vault.emit('delete', new TFile(`${ROOT}/library.json`));
    await vi.advanceTimersByTimeAsync(1000);

    expect(getAtlasStorageRoot()).toBe(movedRoot);
    expect(await vault.app.vault.adapter.exists(ROOT)).toBe(true);
  });

  it('does not reuse the empty old folder while a sync move is between delete and create', async () => {
    const vault = createInMemoryApp({ files: { [`${ROOT}/library.json`]: '{}' } });
    expect(await initializeAtlasStorage(vault.app)).toBe(true);
    await AssetService.getInstance(vault.app).initialize();
    registerVaultSync({
      app: vault.app,
      register: vi.fn(),
      registerEvent: vi.fn(),
    } as never);

    await vault.app.vault.adapter.remove(`${ROOT}/library.json`);
    vault.emit('delete', new TFile(`${ROOT}/library.json`));
    await vi.advanceTimersByTimeAsync(1000);
    expect(getAtlasStorageRoot()).toBe(ROOT);

    const movedRoot = 'Worlds/Current Campaign/Atlas Data';
    const newLibrary = `${movedRoot}/library.json`;
    await vault.app.vault.adapter.write(newLibrary, '{}');
    vault.emit('create', new TFile(newLibrary));
    await vi.advanceTimersByTimeAsync(1000);

    expect(getAtlasStorageRoot()).toBe(movedRoot);
  });

  it('follows an Obsidian folder rename and schedules the vault reconciliation', async () => {
    const vault = createInMemoryApp({
      files: {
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
