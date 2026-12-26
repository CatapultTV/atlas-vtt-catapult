// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { Ticker } from 'pixi.js';
import type { App } from 'obsidian';
import type { MosaicCanvasDeps } from '../../src/app/pixi/mosaicCanvas/mosaicCanvasTypes';

const made: MosaicCanvasDeps[] = [];

vi.mock('../../src/app/MapLoader', () => ({
  MapLoader: { load: vi.fn().mockResolvedValue({ mapData: { grid: { size: 70 } }, image: { kind: 'none' } }) },
  mapImageSourceFor: vi.fn(),
}));
vi.mock('../../src/app/pixi/mosaicCanvas/MosaicCanvasService', () => ({ MosaicCanvasService: { forApp: () => ({}) } }));
vi.mock('../../src/app/pixi/mosaicCanvas/MosaicCanvas', () => ({
  MosaicCanvas: class {
    readonly worldRect = null;
    constructor(readonly deps: MosaicCanvasDeps) { made.push(deps); }
    load(): Promise<void> { return Promise.resolve(); }
    onChange(): () => void { return () => undefined; }
  },
}));

import { MapController } from '../../src/app/MapController';
import { mapImageSourceFor } from '../../src/app/MapLoader';
import { setAtlasStorageMoveInProgress } from '../../src/app/services/assetPaths';

/** A view whose app is stopped, as `bindMapLoadingFrameHold` stops it while a load holds the last frame. */
function heldView(): Parameters<typeof MapController.loadAndDisplay>[1] {
  let mapImage: unknown = null;
  const app = { ticker: { started: false }, renderer: { resolution: 1 }, canvas: document.createElement('canvas') };
  return {
    getMapImage: () => mapImage,
    setMapImage: (image: unknown) => { mapImage = image; },
    getAppInstance: () => app,
    getViewportInstance: () => ({}),
    getGridSystem: () => null,
    initGrid: vi.fn(),
  } as unknown as Parameters<typeof MapController.loadAndDisplay>[1];
}

describe('MapController: the map image while a load holds the frame', () => {
  it('runs the tesserae on a ticker the hold does not stop, and draws them without a fade', async () => {
    const view = heldView();
    await MapController.loadAndDisplay({} as App, view, 'maps/a.atlasmap');

    const deps = made[0];
    expect(deps.ticker).toBe(Ticker.shared);
    expect(deps.ticker).not.toBe(view.getAppInstance().ticker);
    expect(deps.drawAtOnce?.()).toBe(true);

    (view.getAppInstance().ticker as { started: boolean }).started = true;
    expect(deps.drawAtOnce?.()).toBe(false);
  });
});


describe('MapController: background updates during an Atlas storage move', () => {
  it('waits for the settled map reload instead of resolving a background mid-move', () => {
    let onBackgroundChange: ((background: string | null) => void) | undefined;
    const state = { mapLoaded: true, isMapLoading: false, background: 'old/atlas-vtt/assets/map.webp', levels: [], grid: { size: 70 } };
    const store = {
      getState: () => state,
      subscribe: (_selector: unknown, listener: (background: string | null) => void) => {
        onBackgroundChange = listener;
        return () => undefined;
      },
    };
    const mapImage = { load: vi.fn().mockResolvedValue(undefined), mapStretch: null, setStretch: vi.fn() };

    vi.mocked(mapImageSourceFor).mockClear();
    setAtlasStorageMoveInProgress(true);
    try {
      MapController.followBackground({} as App, store as never, mapImage as never);
      onBackgroundChange?.('new/atlas-vtt/assets/map.webp');
      expect(mapImageSourceFor).not.toHaveBeenCalled();
      expect(mapImage.load).not.toHaveBeenCalled();
    } finally {
      setAtlasStorageMoveInProgress(false);
    }
  });
});
