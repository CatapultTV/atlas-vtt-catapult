import { describe, expect, it, vi } from 'vitest';
import { initializeAssetsAfterStoragePathReady } from '../../src/app/services/ServiceManager';

describe('asset service startup', () => {
  it('waits for the configured storage path before initializing assets', async () => {
    let resolveStoragePath!: () => void;
    const storagePathReady = new Promise<void>((resolve) => { resolveStoragePath = resolve; });
    const initialize = vi.fn().mockResolvedValue(undefined);

    const initialization = initializeAssetsAfterStoragePathReady({ initialize }, storagePathReady);

    expect(initialize).not.toHaveBeenCalled();
    resolveStoragePath();
    await initialization;
    expect(initialize).toHaveBeenCalledOnce();
  });
});
