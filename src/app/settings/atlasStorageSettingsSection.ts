import { getAtlasStorageRoot, notifyAtlasStorageChanged, refreshAtlasStorageLocation, setManualAtlasStorageRoot, useAutomaticAtlasStorage } from '../atlasStorageInit';
import { showNotice } from '../ui/notice';
import { t } from '../i18n';
import type { AtlasSettingSection } from './settingSections';

/** The storage folder can be discovered automatically or pinned to a vault-relative path. */
export function atlasStorageSettingsSection(): AtlasSettingSection {
  return {
    heading: t('settings.storage.atlasHeading'),
    rows: [{
      name: t('settings.storage.location'),
      desc: t('settings.storage.locationHint'),
      aliases: ['folder', 'directory', 'path', 'vault', 'library'],
      render: (setting) => {
        let path = getAtlasStorageRoot();
        let input: HTMLInputElement | undefined;
        setting.addText((text) => {
          text.setPlaceholder('atlas-vtt').setValue(path).onChange((value) => { path = value; });
          input = text.inputEl;
        });
        setting.addButton((button) => {
          button.setButtonText(t('settings.storage.usePath')).onClick(() => {
            void setManualAtlasStorageRoot(path).then(() => {
              notifyAtlasStorageChanged();
              showNotice(t('settings.storage.pathSaved'));
            }).catch((error: unknown) => {
              showNotice(error instanceof Error ? error.message : t('settings.storage.pathInvalid'));
              input?.focus();
            });
          });
        });
        setting.addButton((button) => {
          button.setButtonText(t('settings.storage.refresh')).onClick(() => {
            void refreshAtlasStorageLocation().then((found) => {
              if (!found) throw new Error(t('settings.storage.pathInvalid'));
              path = getAtlasStorageRoot();
              if (input) input.value = path;
              notifyAtlasStorageChanged();
              showNotice(t('settings.storage.refreshed'));
            }).catch((error: unknown) => {
              showNotice(error instanceof Error ? error.message : t('settings.storage.pathInvalid'));
            });
          });
        });
        setting.addButton((button) => {
          button.setButtonText(t('settings.storage.automatic')).onClick(() => {
            void useAutomaticAtlasStorage().then(() => {
              path = getAtlasStorageRoot();
              notifyAtlasStorageChanged();
              if (input) input.value = path;
              showNotice(t('settings.storage.automaticEnabled'));
            }).catch(() => showNotice(t('settings.storage.pathInvalid')));
          });
        });
      },
    }],
  };
}
