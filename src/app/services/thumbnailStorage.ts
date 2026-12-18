import { TFile, type App } from 'obsidian';
import type { DerivedFormat } from '../imageProcessing/imageEncoder';
import { ATLAS_VTT_DIR, getAtlasStorageRevision, isAtlasStorageRecoveryPaused } from './assetPaths';
import { ensureFolder } from '../plugin/vaultFolders';
import { derivedImageExtension } from './assetImageFiles';
import { isVideoMapPath, videoMimeType } from '../pixi/mosaicCanvas/video/videoMapFiles';
import { videoPosterBlob } from '../pixi/mosaicCanvas/video/videoPoster';

type ThumbnailRenderer = (source: Blob, size: number) => Promise<ArrayBuffer>;
type ThumbnailPath = (imagePath: string, extension: DerivedFormat) => string;

function assertStorageRevision(revision: number): void {
  if (isAtlasStorageRecoveryPaused() || getAtlasStorageRevision() !== revision) throw new Error('Atlas storage is unavailable while a thumbnail was being generated');
}

/** Renders an image (or video poster) and stores its thumbnail under the current Atlas root. */
export async function createThumbnailForImage(
  app: App,
  imagePath: string,
  render: ThumbnailRenderer,
  thumbnailPathFor: ThumbnailPath,
  revision = getAtlasStorageRevision(),
): Promise<string> {
  const image = app.vault.getAbstractFileByPath(imagePath);
  if (!(image instanceof TFile)) throw new Error(`Image not found: ${imagePath}`);
  const bytes = await app.vault.readBinary(image);
  const source = isVideoMapPath(imagePath) ? await videoPosterBlob(bytes, videoMimeType(imagePath)) : new Blob([bytes]);
  const thumbnail = await render(source, 256);
  return storeRenderedThumbnail(app, imagePath, thumbnail, revision, thumbnailPathFor);
}

/** Stores already-rendered thumbnail bytes without allowing a stale job to write into an old root. */
export async function storeRenderedThumbnail(
  app: App,
  imagePath: string,
  thumbnail: ArrayBuffer,
  revision: number,
  thumbnailPathFor: ThumbnailPath,
): Promise<string> {
  const path = thumbnailPathFor(imagePath, derivedImageExtension(thumbnail));
  assertStorageRevision(revision);
  const existing = app.vault.getAbstractFileByPath(path);
  if (existing instanceof TFile) {
    await app.vault.modifyBinary(existing, thumbnail);
    return path;
  }
  const storageRoot = ATLAS_VTT_DIR;
  if ((await app.vault.adapter.stat(storageRoot))?.type !== 'folder') return path;
  assertStorageRevision(revision);
  await ensureFolder(app, `${storageRoot}/assets/thumbnails`);
  assertStorageRevision(revision);
  await app.vault.createBinary(path, thumbnail);
  return path;
}
