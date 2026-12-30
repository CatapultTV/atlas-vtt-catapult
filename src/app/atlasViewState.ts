import type { SceneTab } from './types/sceneTabTypes';
import type { ViewCamera } from './pixi/viewCamera';
import { isRecord } from './utils/guards';
import { isScenePath } from './utils/sceneFiles';

/** Tabs of other files (older versions opened map images as scenes) are dropped on restore. */
export function isSceneTab(value: unknown): value is SceneTab {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.filePath === 'string'
    && isScenePath(value.filePath)
    && typeof value.displayName === 'string';
}

export function isViewCamera(value: unknown): value is ViewCamera {
  return isRecord(value)
    && typeof value.centerX === 'number'
    && typeof value.centerY === 'number'
    && typeof value.scale === 'number';
}
