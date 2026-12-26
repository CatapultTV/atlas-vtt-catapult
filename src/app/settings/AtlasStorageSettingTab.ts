import { Notice, PluginSettingTab, Setting, type App, type Plugin } from 'obsidian';
import { configureAtlasStoragePath } from '../atlasStorageInit';
import { ATLAS_VTT_DIR } from '../services/assetPaths';

/** The storage location belongs to Obsidian's plugin settings, not Atlas' in-app settings. */
export class AtlasStorageSettingTab extends PluginSettingTab {
  constructor(app: App, plugin: Plugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    let path = ATLAS_VTT_DIR;

    new Setting(containerEl)
      .setName('Atlas storage folder')
      .setDesc('Vault path to the folder named "atlas-vtt". Changing this does not move existing files. If the folder is missing, Atlas will ask whether to recreate it or wait.')
      .addText((text) => {
        text.setValue(path);
        text.setPlaceholder('atlas-vtt');
        text.onChange((value) => { path = value.trim(); });
      })
      .addButton((button) => {
        button.setButtonText('Apply');
        button.setCta();
        button.onClick(() => {
          void configureAtlasStoragePath(this.app, path).then(
            () => new Notice('Atlas storage folder path updated.'),
            (error: unknown) => new Notice(error instanceof Error ? error.message : 'Could not update the Atlas storage folder path.'),
          );
        });
      });
  }
}
