import { ButtonComponent, Modal, type App } from 'obsidian';
import { t } from '../i18n';

class MissingAtlasStorageModal extends Modal {
  private readonly finishChoice: (recreate: boolean) => void;
  private settled = false;

  constructor(app: App, path: string, finishChoice: (recreate: boolean) => void) {
    super(app);
    this.finishChoice = finishChoice;
    this.setTitle(t('storage.missingTitle'));
    this.contentEl.createEl('p', { text: t('storage.missingMessage', { path }) });
  }

  onOpen(): void {
    const buttons = this.contentEl.createDiv({ cls: 'modal-button-container' });
    new ButtonComponent(buttons)
      .setButtonText(t('storage.recreate'))
      .setCta()
      .onClick(() => this.finish(true));
    new ButtonComponent(buttons)
      .setButtonText(t('storage.wait'))
      .onClick(() => this.finish(false));
  }

  onClose(): void {
    if (this.settled) return;
    this.settled = true;
    this.finishChoice(false);
  }

  private finish(recreate: boolean): void {
    if (this.settled) return;
    this.settled = true;
    this.finishChoice(recreate);
    this.close();
  }
}

/** Ask before recreating storage that belonged to an existing installation. */
export function askToRecreateAtlasStorage(app: App, path: string): Promise<boolean> {
  return new Promise((resolve) => {
    new MissingAtlasStorageModal(app, path, resolve).open();
  });
}
