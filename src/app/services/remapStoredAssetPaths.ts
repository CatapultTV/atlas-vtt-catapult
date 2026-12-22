import type { Asset, AssetMetadata, CollectionMetadata } from './AssetService';

/** Rebase one asset's path fields in memory. */
export function remapAssetStoragePaths(asset: Asset, move: (path: string) => string): void {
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

/** Rebase a collection's path settings in memory. */
export function remapCollectionStoragePaths(collection: CollectionMetadata, move: (path: string) => string): void {
  if (collection.coverPath) collection.coverPath = move(collection.coverPath);
  const settings = collection.settings;
  if (!settings) return;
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

/** Rebase paths in a detached metadata copy, never in the records kept for saving. */
export function remapStoredAssetPaths(metadata: AssetMetadata, move: (path: string) => string): void {
  for (const asset of Object.values(metadata.assets)) remapAssetStoragePaths(asset, move);
  for (const collection of Object.values(metadata.collections)) remapCollectionStoragePaths(collection, move);
}

const pathNeedsRemap = (path: string | undefined, move: (path: string) => string): boolean =>
  path !== undefined && move(path) !== path;

/** Returns a detached asset only when one of its paths needs rebasing. */
export function remappedAsset(asset: Asset, move: (path: string) => string): Asset {
  const paths = [asset.filePath];
  switch (asset.type) {
    case 'token':
      paths.push(asset.imagePath, asset.thumbnailPath, asset.statblockPath);
      break;
    case 'map':
      paths.push(asset.mapFilePath, asset.thumbnailPath);
      break;
    case 'scene':
      paths.push(asset.data?.mapPath);
      break;
    case 'note':
      paths.push(asset.notePath);
      break;
    case 'encounter':
    case 'player':
      for (const token of [...(asset.tokens ?? []), ...(asset.data?.tokens ?? [])]) paths.push(token.imagePath, token.statblockPath);
      break;
  }
  if (!paths.some((path) => pathNeedsRemap(path, move))) return asset;
  const copy = structuredClone(asset);
  remapAssetStoragePaths(copy, move);
  return copy;
}

/** Returns a detached collection only when one of its paths needs rebasing. */
export function remappedCollection(collection: CollectionMetadata, move: (path: string) => string): CollectionMetadata {
  const settings = collection.settings;
  const paths = [
    collection.coverPath,
    settings?.enemyImagePath,
    ...Object.values(settings?.statblockRoleFolders ?? {}),
    ...(settings?.lootBases ?? []),
    ...(settings?.randomTables ?? []).flatMap((table) => [table.path, table.saveFolder]),
    ...(settings?.party ?? []).map((member) => member.imagePath),
  ];
  if (!paths.some((path) => pathNeedsRemap(path, move))) return collection;
  const copy = structuredClone(collection);
  remapCollectionStoragePaths(copy, move);
  return copy;
}

/** Finds a token by the path it resolves to at the current storage root. */
export function findTokenByImagePath(metadata: AssetMetadata, imagePath: string, move: (path: string) => string): Asset | null {
  const target = move(imagePath);
  const asset = Object.values(metadata.assets).find(
    (candidate) => candidate.type === 'token' && move(candidate.imagePath) === target,
  );
  return asset ? remappedAsset(asset, move) : null;
}

/** Finds the collection owning a map path, accepting paths from before the folder moved. */
export function collectionIdForMap(metadata: AssetMetadata, mapFilePath: string, move: (path: string) => string): string | null {
  const match = move(mapFilePath).match(/collections\/([^/]+)\//);
  const candidate = match?.[1];
  if (!candidate) return null;
  if (metadata.collections[candidate]) return candidate;
  const normalized = candidate.toLowerCase();
  return Object.keys(metadata.collections).find((id) => id.toLowerCase() === normalized) ?? null;
}
