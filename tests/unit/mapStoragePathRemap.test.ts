import { describe, expect, it } from 'vitest';
import { createInMemoryApp } from '../mocks/inMemoryVault';
import { mapImageSourceFor } from '../../src/app/MapLoader';
import { remapMapStoragePaths, type LegacyMapFile } from '../../src/app/services/MapPersistence';
import { addAtlasStoragePathAliases, setAtlasStoragePath } from '../../src/app/services/assetPaths';

describe('scene paths after moving Atlas storage', () => {
  it('rebases map, level, roof and token paths before loading scene assets', () => {
    setAtlasStoragePath('Campaign/atlas-vtt');
    addAtlasStoragePathAliases(['atlas-vtt']);

    const { app } = createInMemoryApp({
      files: { 'Campaign/atlas-vtt/assets/world.png': 'image' },
    });
    const scene: LegacyMapFile = {
      background: 'atlas-vtt/assets/world.png',
      levels: [{
        id: 'ground',
        name: 'Ground',
        elevation: { bottom: 0, top: 10 },
        background: 'atlas-vtt/assets/world.png',
        foreground: 'atlas-vtt/assets/roof.png',
      }],
      objects: {
        tokens: {
          hero: {
            id: 'hero',
            kind: 'token',
            x: 0,
            y: 0,
            imagePath: 'atlas-vtt/assets/hero.png',
            statblockPath: 'atlas-vtt/collections/monsters/hero.json',
          },
        },
      },
    };

    remapMapStoragePaths(scene);

    expect(scene.background).toBe('Campaign/atlas-vtt/assets/world.png');
    expect(scene.levels?.[0]).toMatchObject({
      background: 'Campaign/atlas-vtt/assets/world.png',
      foreground: 'Campaign/atlas-vtt/assets/roof.png',
    });
    expect(scene.objects?.tokens?.hero).toMatchObject({
      imagePath: 'Campaign/atlas-vtt/assets/hero.png',
      statblockPath: 'Campaign/atlas-vtt/collections/monsters/hero.json',
    });
    expect(mapImageSourceFor(app, scene.background, 70)).toMatchObject({ kind: 'file' });
  });
});
