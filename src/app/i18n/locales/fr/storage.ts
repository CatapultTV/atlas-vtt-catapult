import type { Message } from '../../types';

export const storage = {
  'storage.missingTitle': 'Dossier de stockage d’Atlas introuvable',
  'storage.missingMessage': 'Atlas n’a pas trouvé le dossier de stockage existant à l’emplacement « {path} ». Voulez-vous le recréer maintenant ou attendre qu’Atlas le recherche à nouveau ?',
  'storage.recreate': 'Recréer le dossier',
  'storage.wait': 'Attendre',
} as const satisfies Record<string, Message>;
