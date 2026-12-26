import type { Message } from '../../types';

export const storage = {
  'storage.missingTitle': 'Cartella di archiviazione di Atlas non trovata',
  'storage.missingMessage': 'Atlas non è riuscito a trovare la cartella di archiviazione esistente in "{path}". Vuoi ricrearla ora o attendere che Atlas la cerchi di nuovo?',
  'storage.recreate': 'Ricrea cartella',
  'storage.wait': 'Attendi',
} as const satisfies Record<string, Message>;
