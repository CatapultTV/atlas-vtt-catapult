/**
 * Returns the path after a folder rename, or null when the path is outside that folder.
 */
export function pathAfterFolderRename(path: string, oldPath: string, newPath: string): string | null {
  if (path !== oldPath && !path.startsWith(`${oldPath}/`)) return null;
  return path === oldPath ? newPath : `${newPath}/${path.slice(oldPath.length + 1)}`;
}
