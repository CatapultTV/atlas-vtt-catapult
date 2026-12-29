import type { Message } from '../../types';

export const storage = {
  'storage.missingTitle': 'Atlas storage folder missing',
  'storage.missingMessage': 'Atlas could not find its existing storage folder at "{path}". Recreate it now, or wait while Atlas looks for it again?',
  'storage.recreate': 'Recreate folder',
  'storage.wait': 'Wait',
} as const satisfies Record<string, Message>;
