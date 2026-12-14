import type { App } from 'obsidian';
import { t } from '../i18n';
import { ATLAS_VTT_DIR } from '../services/assetPaths';
import { setAtlasStorageLocation } from '../atlasStorageInit';
import { showNotice } from '../ui/notice';
import type { AtlasSettingSection } from './settingSections';

/** A fallback for a GM whose moved Atlas folder could not be found automatically. */
export function storageSettingsSection(app: App): AtlasSettingSection {
  return {
    heading: t('settings.storage.heading'),
    rows: [{
      name: t('settings.storage.path'),
      desc: t('settings.storage.pathDesc'),
      render: (setting) => {
        let path = ATLAS_VTT_DIR;
        setting.addText((text) => text
          .setValue(path)
          .setPlaceholder('Folder/atlas-vtt')
          .onChange((value) => { path = value; }));
        setting.addButton((button) => button
          .setButtonText(t('settings.storage.usePath'))
          .onClick(() => {
            void setAtlasStorageLocation(app, path).then((used) => {
              if (!used) showNotice(t('settings.storage.invalidPath'), 4000);
            }).catch((error: unknown) => {
              console.error('[Atlas] Could not use the selected storage folder:', error);
              showNotice(t('settings.storage.invalidPath'), 4000);
            });
          }));
      },
    }],
  };
}
