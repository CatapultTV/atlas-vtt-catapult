import type { Message } from '../../types';

export const storage = {
  'storage.missingTitle': 'Atlas storage folder missing',
  'storage.missingMessage': 'Atlas could not find its storage folder at "{path}". Recreate it here, or wait for the existing folder to return at this location?',
  'storage.recreate': 'Recreate folder',
  'storage.wait': 'Wait',
} as const satisfies Record<string, Message>;
