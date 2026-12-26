import type { Message } from '../../types';

export const storage = {
  'storage.missingTitle': 'Falta la carpeta de almacenamiento de Atlas',
  'storage.missingMessage': 'Atlas no pudo encontrar su carpeta de almacenamiento existente en "{path}". ¿Quieres volver a crearla ahora o esperar mientras Atlas vuelve a buscarla?',
  'storage.recreate': 'Volver a crear la carpeta',
  'storage.wait': 'Esperar',
} as const satisfies Record<string, Message>;
