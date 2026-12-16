import type { Translation } from '../../types';

export const notice: Translation = {
  'notice.dashboardOpenFailed': 'Не удалось открыть панель',
  'notice.openImageFirst': 'Сначала откройте изображение',
  'notice.measuresFull': 'На карте можно хранить не больше {count} измерений. Удалите одно, чтобы сохранить другое.',
  'notice.drawingsFull': 'На карте помещается не больше {count} рисунков. Сотрите часть, чтобы рисовать дальше.',
  'notice.textsFull': 'На карте помещается не больше {count} текстов. Удалите один, чтобы добавить другой.',
  'notice.drawingCutFull': 'Этот рисунок больше нельзя резать. Сотрите его целиком.',
  'notice.drawingsLeftOut': 'На этой карте больше {count} рисунков. Показаны только первые {count}.',
  'notice.textsLeftOut': 'На этой карте больше {count} текстов. Показаны только первые {count}.',
  'notice.restartForAtlas': 'Всё ещё загружена прежняя версия Atlas. Перезапустите Obsidian, чтобы загрузить эту.',
  'notice.systemTooOld': 'Система этого устройства слишком стара для Atlas.',
  'notice.settingsUnread': 'Atlas не смог прочитать файл настроек и пока использует настройки по умолчанию. Чтобы файл не пострадал, Atlas не сохраняет настройки, пока снова не сможет его прочитать. Перезапустите Obsidian, чтобы попробовать снова.',
  'notice.settingsBroken': 'Atlas не смог прочитать файл настроек и переместил его в {path}; ваши настройки начинаются заново.',
  'notice.storageMissingTitle': "Папка хранилища Atlas не найдена",
  'notice.storageMissingBody': 'Atlas больше не может найти папку данных по пути {path}. Возможно, она была перемещена. Выполнить поиск по хранилищу или создать папку заново по последнему известному пути?',
  'notice.storageScan': 'Найти в хранилище',
  'notice.storageScanNotFound': 'Atlas не удалось найти папку atlas-vtt. Вы можете создать её заново по последнему известному пути или выйти из Atlas.',
  'notice.storageRecreate': "Создать папку заново",
  'notice.storageLeave': "Выйти из Atlas",
};
