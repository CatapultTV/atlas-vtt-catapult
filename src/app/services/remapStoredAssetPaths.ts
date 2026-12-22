import type { AssetMetadata } from './AssetService';

/** Rebase paths held in memory without rewriting the user's files just because their parent folder moved. */
export function remapStoredAssetPaths(metadata: AssetMetadata, move: (path: string) => string): void {
  for (const asset of Object.values(metadata.assets)) {
    if (asset.filePath) asset.filePath = move(asset.filePath);
    switch (asset.type) {
      case 'token':
        asset.imagePath = move(asset.imagePath);
        if (asset.thumbnailPath) asset.thumbnailPath = move(asset.thumbnailPath);
        if (asset.statblockPath) asset.statblockPath = move(asset.statblockPath);
        break;
      case 'map':
        asset.mapFilePath = move(asset.mapFilePath);
        if (asset.thumbnailPath) asset.thumbnailPath = move(asset.thumbnailPath);
        break;
      case 'scene':
        if (asset.data?.mapPath) asset.data.mapPath = move(asset.data.mapPath);
        break;
      case 'note':
        asset.notePath = move(asset.notePath);
        break;
      case 'encounter':
      case 'player':
        for (const token of [...(asset.tokens ?? []), ...(asset.data?.tokens ?? [])]) {
          token.imagePath = move(token.imagePath);
          if (token.statblockPath) token.statblockPath = move(token.statblockPath);
        }
        break;
      case 'statblock':
      case 'character':
        break;
    }
  }

  for (const collection of Object.values(metadata.collections)) {
    if (collection.coverPath) collection.coverPath = move(collection.coverPath);
    const settings = collection.settings;
    if (!settings) continue;
    if (settings.enemyImagePath) settings.enemyImagePath = move(settings.enemyImagePath);
    if (settings.statblockRoleFolders) {
      settings.statblockRoleFolders = Object.fromEntries(
        Object.entries(settings.statblockRoleFolders).map(([role, path]) => [role, move(path)]),
      );
    }
    if (settings.lootBases) settings.lootBases = settings.lootBases.map(move);
    if (settings.randomTables) {
      settings.randomTables = settings.randomTables.map((table) => ({
        ...table,
        path: move(table.path),
        ...(table.saveFolder && { saveFolder: move(table.saveFolder) }),
      }));
    }
    if (settings.party) {
      settings.party = settings.party.map((member) => ({
        ...member,
        ...(member.imagePath && { imagePath: move(member.imagePath) }),
      }));
    }
  }
}
