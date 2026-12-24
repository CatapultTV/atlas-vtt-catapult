import type { Message } from '../../types';

export const storage = {
  'storage.missingTitle': 'Папка хранилища Atlas не найдена',
  'storage.missingMessage': 'Atlas не удалось найти существующую папку хранилища по пути «{path}». Создать её заново или подождать, пока Atlas выполнит повторный поиск?',
  'storage.recreate': 'Создать папку заново',
  'storage.wait': 'Подождать',
} as const satisfies Record<string, Message>;
