import type { Message } from '../../types';

export const storage = {
  'storage.missingTitle': 'Pasta de armazenamento do Atlas não encontrada',
  'storage.missingMessage': 'O Atlas não conseguiu encontrar a pasta de armazenamento existente em "{path}". Quer recriá-la agora ou aguardar enquanto o Atlas procura novamente?',
  'storage.recreate': 'Recriar pasta',
  'storage.wait': 'Aguardar',
} as const satisfies Record<string, Message>;
