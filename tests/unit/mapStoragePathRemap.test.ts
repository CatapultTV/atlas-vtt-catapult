import { describe, expect, it } from 'vitest';
import { createInMemoryApp } from '../mocks/inMemoryVault';
import { mapImageSourceFor } from '../../src/app/MapLoader';
import { remapMapStoragePaths } from '../../src/app/services/sceneStoragePaths';
import { createAtlasStorage, type LegacyMapFile } from '../../src/app/services/MapPersistence';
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
    });
    expect(mapImageSourceFor(app, scene.background, 70)).toMatchObject({ kind: 'file' });
  });

  it('resolves a stale in-memory background path after the storage folder moves', () => {
    setAtlasStoragePath('Campaign/atlas-vtt');
    addAtlasStoragePathAliases(['atlas-vtt']);
    const { app } = createInMemoryApp({
      files: { 'Campaign/atlas-vtt/assets/world.png': 'image' },
    });

    const source = mapImageSourceFor(app, 'atlas-vtt/assets/world.png', 70);

    expect(source.kind).toBe('file');
    expect(source.kind === 'file' && source.file.path).toBe('Campaign/atlas-vtt/assets/world.png');
  });

  it('rebases paths when a closed scene is restored through persisted storage', async () => {
    setAtlasStoragePath('Campaign/atlas-vtt');
    addAtlasStoragePathAliases(['atlas-vtt']);

    const mapPath = 'Campaign/atlas-vtt/scenes/world.atlasmap';
    const savedState = {
      version: 4,
      mapPath: 'atlas-vtt/scenes/world.atlasmap',
      background: 'atlas-vtt/assets/world.png',
      grid: null,
      camera: { x: 0, y: 0, scale: 1 },
      objects: {
        tokens: {},
        fog: {},
        pins: {},
        texts: {},
        drawings: {},
        walls: {},
        lights: {},
      },
    } satisfies LegacyMapFile & { mapPath: string };

    const { app } = createInMemoryApp({
      files: {
        [mapPath]: JSON.stringify({ version: 4, state: savedState }),
        'Campaign/atlas-vtt/assets/world.png': 'image',
      },
    });
    const storage = createAtlasStorage<
      { mapPath: string | null; mapLoaded?: boolean },
      LegacyMapFile & { mapPath?: string | null }
    >(app, { getState: () => ({ mapPath, mapLoaded: true }) });

    const restored = await storage.getItem('state');

    expect(restored?.state.background).toBe('Campaign/atlas-vtt/assets/world.png');
  });
});
