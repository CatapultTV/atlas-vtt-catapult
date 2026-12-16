import type { Translation } from '../../types';

export const notice: Translation = {
  'notice.dashboardOpenFailed': 'Erro ao abrir o painel',
  'notice.openImageFirst': 'Abra um arquivo de imagem primeiro',
  'notice.measuresFull': 'Um mapa pode guardar {count} medições. Exclua uma para guardar outra.',
  'notice.drawingsFull': 'Um mapa pode ter {count} desenhos. Apague alguns para desenhar mais.',
  'notice.textsFull': 'Um mapa pode ter {count} textos. Exclua um para adicionar outro.',
  'notice.drawingCutFull': 'Este desenho não pode mais ser cortado. Apague-o inteiro.',
  'notice.drawingsLeftOut': 'Este mapa tem mais de {count} desenhos. Só os primeiros {count} são mostrados.',
  'notice.textsLeftOut': 'Este mapa tem mais de {count} textos. Só os primeiros {count} são mostrados.',
  'notice.restartForAtlas': 'Uma versão anterior do Atlas ainda está carregada. Reinicie o Obsidian para carregar esta.',
  'notice.systemTooOld': 'O sistema deste dispositivo é antigo demais para o Atlas.',
  'notice.settingsUnread': 'O Atlas não conseguiu ler o arquivo de configurações e usa por enquanto as configurações padrão. Para proteger o arquivo, o Atlas não salva configurações até conseguir lê-lo de novo. Reinicie o Obsidian para tentar de novo.',
  'notice.settingsBroken': 'O Atlas não conseguiu ler o arquivo de configurações e o moveu para {path}; suas configurações começam do zero.',
  'notice.storageMissingTitle': "Pasta de armazenamento do Atlas não encontrada",
  'notice.storageMissingBody': 'O Atlas não consegue mais encontrar a pasta de dados em {path}. Ela pode ter sido movida. Deseja procurar a pasta no cofre ou recriá-la no último local conhecido?',
  'notice.storageScan': 'Procurar no cofre',
  'notice.storageScanNotFound': 'O Atlas não encontrou uma pasta atlas-vtt. Você pode recriá-la no último local conhecido ou sair do Atlas.',
  'notice.storageRecreate': "Recriar pasta",
  'notice.storageLeave': "Sair do Atlas",
};
