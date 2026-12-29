import type { LegacyMapFile } from './MapPersistence';
import { remapAtlasStoragePath } from './assetPaths';

/**
 * Rebase the vault paths held inside a scene after its Atlas storage folder moves.
 * These paths live in scene files, separately from the asset-library metadata.
 */
export function remapMapStoragePaths(state: LegacyMapFile): void {
  if (state.background) state.background = remapAtlasStoragePath(state.background);

  for (const level of state.levels ?? []) {
    if (level.background) level.background = remapAtlasStoragePath(level.background);
    if (level.foreground) level.foreground = remapAtlasStoragePath(level.foreground);
  }

  for (const token of Object.values(state.objects?.tokens ?? {})) {
    if (token.imagePath) token.imagePath = remapAtlasStoragePath(token.imagePath);
  }
}

