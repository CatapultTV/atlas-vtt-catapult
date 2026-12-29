import { describe, expect, it, vi } from 'vitest';
import { waitForWorkspaceLayout } from '../../src/app/atlasStorageInit';
import { createInMemoryApp } from '../mocks/inMemoryVault';

describe('waitForWorkspaceLayout', () => {
  it('waits for Obsidian to finish restoring the workspace', async () => {
    const vault = createInMemoryApp();
    let markLayoutReady: (() => void) | undefined;
    vault.app.workspace.onLayoutReady = vi.fn((callback: () => void) => {
      markLayoutReady = callback;
    });

    let resolved = false;
    const ready = waitForWorkspaceLayout(vault.app).then(() => { resolved = true; });

    await Promise.resolve();
    expect(resolved).toBe(false);
    expect(vault.app.workspace.onLayoutReady).toHaveBeenCalledOnce();

    markLayoutReady?.();
    await ready;
    expect(resolved).toBe(true);
  });
});
