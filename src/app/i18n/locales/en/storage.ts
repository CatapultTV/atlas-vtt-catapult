import type { Message } from '../../types';

export const storage = {
  'storage.invalidMarker': 'Atlas found an unreadable storage marker at {path}. Its files have been left untouched.',
  'storage.invalidMarkerGeneric': 'Atlas could not read its storage marker. Correct the marker or restore it from sync before continuing.',
  'storage.hiddenFolder': 'Atlas storage must be inside a visible folder in your vault, not inside a hidden folder. Its contents have been left untouched.',
  'storage.multipleMarkers': 'Atlas found more than one storage marker. Wait for vault sync to finish, then remove any duplicate Atlas storage folder before continuing.',
  'storage.markerWaiting': 'Atlas found its storage marker, but its library files have not arrived yet. Wait for sync to finish, or use this folder anyway.',
  'storage.useMarker': 'Use this folder anyway',
  'storage.legacyPrompt': 'Atlas found an older, unmarked Atlas folder. Wait for vault sync to finish, or choose to adopt this folder.',
  'storage.useExisting': 'Use existing Atlas folder',
  'storage.newPrompt': 'Atlas has not found a visible storage folder. Wait for vault sync to finish; Atlas storage must not be inside a hidden folder. Otherwise, create a new library in the default folder.',
  'storage.createNew': 'Create new Atlas library',
  'storage.selectionFailed': 'Atlas could not use that storage folder. Its files have been left untouched; check the console for details.',
  'storage.setupChanged': 'Another Atlas storage folder appeared while Atlas was setting up this one. Restart Atlas after vault sync finishes so it can safely use the existing library.',
  'storage.missing': 'Atlas cannot currently find its visible storage folder. Wait for vault sync to finish and make sure the folder is not hidden. Its library has not been reset or recreated.',
} as const satisfies Record<string, Message>;
