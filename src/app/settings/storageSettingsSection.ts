import type { App } from 'obsidian';
import { showNotice } from '../ui/notice';
import { configureAtlasStoragePath } from '../atlasStorageInit';
import { ATLAS_VTT_DIR } from '../services/assetPaths';
import { t } from '../i18n';
import type { AtlasSettingSection } from './settingSections';

/** The vault location of Atlas' storage folder, configured through Obsidian's plugin settings. */
export function storageSettingsSection(app: App): AtlasSettingSection {
  return {
    heading: t('settings.storage.heading'),
    rows: [{
      name: 'Atlas Storage Path',
      desc: 'Vault path to the folder named "atlas-vtt". Changing this does not move existing files. If the folder is missing, Atlas will ask whether to recreate it or wait.',
      aliases: ['folder', 'directory', 'location', 'atlas-vtt'],
      render: (setting) => {
        let path = ATLAS_VTT_DIR;
        setting.addText((text) => {
          text.setValue(path);
          text.setPlaceholder('atlas-vtt');
          text.onChange((value) => { path = value.trim(); });
        });
        setting.addButton((button) => {
          button.setButtonText('Apply');
          button.setCta();
          button.onClick(() => {
            void configureAtlasStoragePath(app, path).then(
              () => showNotice('Atlas storage folder path updated.'),
              (error: unknown) => showNotice(error instanceof Error ? error.message : 'Could not update the Atlas storage folder path.'),
            );
          });
        });
      },
    }],
  };
}
