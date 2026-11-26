import firebaseConfig from '../../../firebase-applet-config.json';
import { DOCX_MIME, GOOGLE_DOC_MIME, type GoogleDriveDocItem } from './googleDocsHelper';

export type GooglePickerMode = 'documents' | 'backups' | 'all';

interface PickerDocPayload {
  id?: string;
  name?: string;
  mimeType?: string;
  lastEditedUtc?: number;
  url?: string;
}

interface PickerCallbackData {
  action?: string;
  docs?: PickerDocPayload[];
}

interface GapiWindow extends Window {
  gapi?: {
    load: (
      moduleName: string,
      options: { callback: () => void; onerror?: () => void; timeout?: number; ontimeout?: () => void }
    ) => void;
  };
  google?: {
    picker?: {
      Action: { PICKED: string; CANCEL: string };
      ViewId: { DOCS: string };
      Feature: { NAV_HIDDEN: string; SUPPORT_DRIVES: string };
      DocsView: new (viewId?: string) => {
        setIncludeFolders: (include: boolean) => unknown;
        setSelectFolderEnabled: (enabled: boolean) => unknown;
        setOwnedByMe?: (ownedByMe: boolean) => unknown;
        setMimeTypes: (mimeTypes: string) => unknown;
        setQuery: (query: string) => unknown;
        setMode: (mode: string) => unknown;
      };
      DocsViewMode?: { LIST: string; GRID: string };
      PickerBuilder: new () => {
        setTitle: (title: string) => unknown;
        setLocale: (locale: string) => unknown;
        setAppId: (appId: string) => unknown;
        setOAuthToken: (token: string) => unknown;
        setOrigin: (origin: string) => unknown;
        addView: (view: unknown) => unknown;
        enableFeature: (feature: string) => unknown;
        setCallback: (cb: (data: PickerCallbackData) => void) => unknown;
        build: () => { setVisible: (visible: boolean) => void };
      };
    };
  };
}

let pickerScriptPromise: Promise<void> | null = null;

function resolvePickerOrigin(): string {
  if (typeof window === 'undefined') return '';
  const ancestorOrigins = (window.location as Location & { ancestorOrigins?: DOMStringList }).ancestorOrigins;
  if (ancestorOrigins && ancestorOrigins.length > 0) {
    return ancestorOrigins[ancestorOrigins.length - 1];
  }
  return window.location.origin;
}

function loadGapiScript(): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google Picker só pode ser aberto no navegador ou app desktop.'));
  }
  const win = window as GapiWindow;
  if (win.google?.picker) {
    return Promise.resolve();
  }
  if (pickerScriptPromise) {
    return pickerScriptPromise;
  }

  pickerScriptPromise = new Promise<void>((resolve, reject) => {
    const loadPickerModule = () => {
      if (!win.gapi) {
        pickerScriptPromise = null;
        reject(new Error('Biblioteca Google API (gapi) não carregada.'));
        return;
      }
      win.gapi.load('picker', {
        callback: () => {
          if (win.google?.picker) {
            resolve();
          } else {
            pickerScriptPromise = null;
            reject(new Error('Módulo Google Picker indisponível após carregamento.'));
          }
        },
        onerror: () => {
          pickerScriptPromise = null;
          reject(new Error('Falha ao carregar o módulo Google Picker. Verifique sua conexão com a internet.'));
        },
        timeout: 15000,
        ontimeout: () => {
          pickerScriptPromise = null;
          reject(new Error('Tempo limite excedido ao carregar o Google Picker.'));
        },
      });
    };

    if (win.gapi) {
      loadPickerModule();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>('script[data-nf-gapi="true"]');
    if (existing) {
      existing.addEventListener('load', loadPickerModule, { once: true });
      existing.addEventListener(
        'error',
        () => {
          pickerScriptPromise = null;
          reject(new Error('Não foi possível baixar apis.google.com/js/api.js. Verifique sua conexão.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.defer = true;
    script.dataset.nfGapi = 'true';
    script.onload = loadPickerModule;
    script.onerror = () => {
      pickerScriptPromise = null;
      reject(new Error('Não foi possível carregar o Google Picker (apis.google.com). Verifique sua conexão.'));
    };
    document.head.appendChild(script);
  });

  return pickerScriptPromise;
}

/**
 * Opens the official Google Drive Picker dialog using ONLY the non-sensitive `drive.file` scope.
 * Selecting a file in Google Picker automatically grants this app read/write access to that exact file
 * via `setAppId(projectNumber)` — no restricted Drive scopes and no CASA security audit required.
 */
export async function openGoogleDrivePicker(params: {
  accessToken: string;
  mode?: GooglePickerMode;
  title?: string;
}): Promise<GoogleDriveDocItem | null> {
  const { accessToken, mode = 'documents', title } = params;
  await loadGapiScript();

  const win = window as GapiWindow;
  const pickerApi = win.google?.picker;
  if (!pickerApi) {
    throw new Error('Google Picker não pôde ser inicializado.');
  }

  const pickerOrigin = resolvePickerOrigin();
  const appId = String(firebaseConfig.messagingSenderId || '').trim();

  return new Promise<GoogleDriveDocItem | null>((resolve) => {
    const builder = new pickerApi.PickerBuilder();
    builder.setOAuthToken(accessToken);
    builder.setLocale('pt-BR');
    builder.setOrigin(pickerOrigin);
    if (appId) {
      builder.setAppId(appId);
    }
    if (title) {
      builder.setTitle(title);
    }

    if (mode !== 'all' && pickerApi.Feature?.NAV_HIDDEN) {
      builder.enableFeature(pickerApi.Feature.NAV_HIDDEN);
    }

    if (mode === 'documents' || mode === 'all') {
      const docsView = new pickerApi.DocsView(pickerApi.ViewId.DOCS);
      docsView.setIncludeFolders(true);
      docsView.setSelectFolderEnabled(false);
      if (typeof docsView.setOwnedByMe === 'function') {
        docsView.setOwnedByMe(true);
      }
      docsView.setMimeTypes(`${GOOGLE_DOC_MIME},${DOCX_MIME}`);
      if (pickerApi.DocsViewMode?.LIST) {
        docsView.setMode(pickerApi.DocsViewMode.LIST);
      }
      builder.addView(docsView);
    }

    if (mode === 'backups' || mode === 'all') {
      const backupsView = new pickerApi.DocsView(pickerApi.ViewId.DOCS);
      backupsView.setIncludeFolders(true);
      backupsView.setSelectFolderEnabled(false);
      if (typeof backupsView.setOwnedByMe === 'function') {
        backupsView.setOwnedByMe(true);
      }
      backupsView.setQuery('.nfbackup.json');
      if (pickerApi.DocsViewMode?.LIST) {
        backupsView.setMode(pickerApi.DocsViewMode.LIST);
      }
      builder.addView(backupsView);
    }

    builder.setCallback((data: PickerCallbackData) => {
      if (data.action === pickerApi.Action.PICKED && data.docs && data.docs.length > 0) {
        const picked = data.docs[0];
        if (picked.id) {
          resolve({
            id: picked.id,
            name: picked.name || 'Documento Google Drive',
            mimeType: picked.mimeType || GOOGLE_DOC_MIME,
            modifiedTime:
              typeof picked.lastEditedUtc === 'number' && Number.isFinite(picked.lastEditedUtc)
                ? new Date(picked.lastEditedUtc).toISOString()
                : undefined,
            webViewLink: picked.url,
          });
          return;
        }
      }
      if (data.action === pickerApi.Action.CANCEL || data.action === pickerApi.Action.PICKED) {
        resolve(null);
      }
    });

    const picker = builder.build();
    picker.setVisible(true);
  });
}
