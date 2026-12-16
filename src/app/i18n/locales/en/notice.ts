import type { Message } from '../../types';

export const notice = {
  'notice.dashboardOpenFailed': 'Error opening the dashboard',
  'notice.openImageFirst': 'Please open an image file first',
  'notice.measuresFull': 'A map can keep {count} measurements. Delete one to keep another.',
  'notice.drawingsFull': 'A map can hold {count} drawings. Erase some to draw more.',
  'notice.textsFull': 'A map can hold {count} texts. Delete one to add another.',
  'notice.drawingCutFull': 'This drawing cannot be cut any further. Erase it whole instead.',
  'notice.drawingsLeftOut': 'This map has more than {count} drawings. Only the first {count} are shown.',
  'notice.textsLeftOut': 'This map has more than {count} texts. Only the first {count} are shown.',
  'notice.restartForAtlas': 'An earlier Atlas is still loaded. Restart Obsidian to load this one.',
  'notice.systemTooOld': 'This device\'s system is too old for Atlas.',
  'notice.settingsUnread': 'Atlas could not read its settings file and uses the default settings for now. To keep the file safe, Atlas will not save settings until it can read the file again. Restart Obsidian to try again.',
  'notice.settingsBroken': 'Atlas couldn\'t read its settings file and moved it to {path}; your settings start fresh.',
  'notice.storageMissingTitle': 'Atlas storage folder not found',
  'notice.storageMissingBody': 'Atlas can no longer find its data folder at {path}. It may have been moved. Would you like Atlas to scan the vault for it, or recreate it at its last known location?',
  'notice.storageScan': 'Scan vault',
  'notice.storageScanNotFound': 'Atlas could not find an atlas-vtt folder. You can recreate it at the last known location or leave Atlas.',
  'notice.storageRecreate': 'Recreate folder',
  'notice.storageLeave': 'Leave Atlas',
} as const satisfies Record<string, Message>;
