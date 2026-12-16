import type { Translation } from '../../types';

export const notice = {
  "notice.dashboardOpenFailed": "Errore durante l’apertura della bacheca",
  "notice.openImageFirst": "Apri prima un file immagine",
  "notice.measuresFull": "Una mappa può conservare {count} misurazioni. Eliminane una per conservarne un’altra.",
  "notice.drawingsFull": "Una mappa può contenere {count} disegni. Cancellane alcuni per disegnarne altri.",
  "notice.textsFull": "Una mappa può contenere {count} testi. Eliminane uno per aggiungerne un altro.",
  "notice.drawingCutFull": "Questo disegno non può essere tagliato ulteriormente. Cancellalo per intero.",
  "notice.drawingsLeftOut": "Questa mappa ha più di {count} disegni. Vengono mostrati solo i primi {count}.",
  "notice.textsLeftOut": "Questa mappa ha più di {count} testi. Vengono mostrati solo i primi {count}.",
  "notice.restartForAtlas": "È ancora caricata una versione precedente di Atlas. Riavvia Obsidian per caricare questa.",
  "notice.systemTooOld": "Il sistema di questo dispositivo è troppo vecchio per Atlas.",
  'notice.settingsUnread': 'Atlas non è riuscito a leggere il suo file delle impostazioni e per ora usa le impostazioni predefinite. Per proteggere il file, Atlas non salva impostazioni finché non riesce a leggerlo di nuovo. Riavvia Obsidian per riprovare.',
  'notice.settingsBroken': 'Atlas non è riuscito a leggere il suo file delle impostazioni e lo ha spostato in {path}; le tue impostazioni ripartono da zero.',
  'notice.storageMissingTitle': 'Cartella di archiviazione di Atlas non trovata',
  'notice.storageMissingBody': 'Atlas non riesce più a trovare la cartella dei dati in {path}. Potrebbe essere stata spostata. Vuoi cercarla nel vault o ricrearla nell\'ultima posizione conosciuta?',
  'notice.storageScan': 'Cerca nel vault',
  'notice.storageScanNotFound': 'Atlas non ha trovato una cartella atlas-vtt. Puoi ricrearla nell\'ultima posizione conosciuta oppure uscire da Atlas.',
  'notice.storageRecreate': 'Ricrea cartella',
  'notice.storageLeave': 'Esci da Atlas',
} satisfies Translation;
