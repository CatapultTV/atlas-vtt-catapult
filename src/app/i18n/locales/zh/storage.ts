import type { Message } from '../../types';

export const storage = {
  'storage.missingTitle': '未找到 Atlas 存储文件夹',
  'storage.missingMessage': 'Atlas 无法在“{path}”找到现有的存储文件夹。要立即重新创建该文件夹，还是等待 Atlas 再次查找？',
  'storage.recreate': '重新创建文件夹',
  'storage.wait': '等待',
} as const satisfies Record<string, Message>;
