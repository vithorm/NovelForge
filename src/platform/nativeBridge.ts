import { isAndroidNative } from './platform';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export interface NativeSaveResult {
  saved: boolean;
  shared: boolean;
  path?: string;
  message: string;
}

/**
 * Exports a Blob natively on Android via Capacitor Filesystem + Share sheet,
 * or falls back cleanly to browser download on Web.
 */
export async function saveOrShareFileNative(
  blob: Blob,
  fileName: string,
  title: string = 'Exportar manuscrito — NovelForge'
): Promise<NativeSaveResult> {
  if (!isAndroidNative()) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    return {
      saved: true,
      shared: false,
      message: `Arquivo "${fileName}" salvo com sucesso.`,
    };
  }

  const safeName = fileName.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 140) || 'manuscrito.docx';
  const base64Data = arrayBufferToBase64(await blob.arrayBuffer());
  const { Filesystem, Directory } = await import('@capacitor/filesystem');
  const { Share } = await import('@capacitor/share');

  let writtenUri = '';
  let storedLabel = '';

  // Write to Cache first for immediate Android Share Sheet compatibility (FileProvider URI)
  const cachePath = `exports/${safeName}`;
  const cacheRes = await Filesystem.writeFile({
    path: cachePath,
    data: base64Data,
    directory: Directory.Cache,
    recursive: true,
  });
  writtenUri = cacheRes.uri;
  storedLabel = `Cache/${cachePath}`;

  // Also persist a copy in Documents/NovelForge so the author retains local access
  try {
    const docPath = `NovelForge/${safeName}`;
    await Filesystem.writeFile({
      path: docPath,
      data: base64Data,
      directory: Directory.Documents,
      recursive: true,
    });
    storedLabel = `Documentos/NovelForge/${safeName}`;
  } catch {
    // Scoped storage fallback: Cache URI is still valid for Share sheet
  }

  let shared = false;
  try {
    const canShare = await Share.canShare();
    if (canShare.value && writtenUri) {
      await Share.share({
        title,
        text: `Manuscrito exportado pelo NovelForge: ${safeName}`,
        files: [writtenUri],
        dialogTitle: 'Compartilhar ou salvar documento',
      });
      shared = true;
    }
  } catch {
    // User may cancel Android share sheet; file is already written locally
  }

  return {
    saved: true,
    shared,
    path: storedLabel,
    message: shared
      ? `Arquivo "${safeName}" salvo em ${storedLabel} e compartilhado.`
      : `Arquivo "${safeName}" salvo em ${storedLabel}.`,
  };
}

export async function copyToClipboardNative(text: string): Promise<boolean> {
  try {
    if (isAndroidNative()) {
      const { Clipboard } = await import('@capacitor/clipboard');
      await Clipboard.write({ string: text });
      return true;
    }
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export async function readFromClipboardNative(): Promise<string> {
  try {
    if (isAndroidNative()) {
      const { Clipboard } = await import('@capacitor/clipboard');
      const { value } = await Clipboard.read();
      return value || '';
    }
    if (navigator.clipboard?.readText) {
      return await navigator.clipboard.readText();
    }
  } catch {
    // ignore
  }
  return '';
}

export async function openExternalUrlNative(url: string): Promise<void> {
  const safeUrl = url.trim();
  if (!/^https?:\/\//i.test(safeUrl)) return;
  if (isAndroidNative()) {
    const { Browser } = await import('@capacitor/browser');
    await Browser.open({ url: safeUrl, presentationStyle: 'fullscreen' });
    return;
  }
  window.open(safeUrl, '_blank', 'noopener,noreferrer');
}

export async function syncAndroidSystemChrome(isDarkUi: boolean, backgroundHex: string): Promise<void> {
  if (!isAndroidNative()) return;
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: isDarkUi ? Style.Dark : Style.Light });
    if (/^#[0-9a-fA-F]{6}$/.test(backgroundHex)) {
      await StatusBar.setBackgroundColor({ color: backgroundHex });
    }
  } catch {
    // Non-fatal on older WebViews
  }
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide();
  } catch {
    // Non-fatal if already hidden
  }
}

export interface AndroidLifecycleCallbacks {
  onBackButton: () => boolean | Promise<boolean>;
  onAppPause: () => void | Promise<void>;
  onAppResume: () => void | Promise<void>;
  onAppUrlOpen?: (url: string) => void;
}

/**
 * Registers Android hardware back button, appStateChange (background/foreground),
 * and deep-link URL listeners via @capacitor/app.
 */
export function registerAndroidLifecycle(callbacks: AndroidLifecycleCallbacks): () => void {
  if (!isAndroidNative()) return () => {};
  const removers: Array<() => void> = [];
  let disposed = false;

  import('@capacitor/app')
    .then(async ({ App }) => {
      if (disposed) return;

      const backHandle = await App.addListener('backButton', async () => {
        const handled = await callbacks.onBackButton();
        if (!handled) {
          await App.minimizeApp().catch(() => App.exitApp());
        }
      });
      removers.push(() => {
        backHandle.remove().catch(() => {});
      });

      const stateHandle = await App.addListener('appStateChange', (state) => {
        if (state.isActive) {
          callbacks.onAppResume();
        } else {
          callbacks.onAppPause();
        }
      });
      removers.push(() => {
        stateHandle.remove().catch(() => {});
      });

      const pauseHandle = await App.addListener('pause', () => {
        callbacks.onAppPause();
      });
      removers.push(() => {
        pauseHandle.remove().catch(() => {});
      });

      const resumeHandle = await App.addListener('resume', () => {
        callbacks.onAppResume();
      });
      removers.push(() => {
        resumeHandle.remove().catch(() => {});
      });

      if (callbacks.onAppUrlOpen) {
        const urlHandle = await App.addListener('appUrlOpen', (event) => {
          if (event?.url) callbacks.onAppUrlOpen?.(event.url);
        });
        removers.push(() => {
          urlHandle.remove().catch(() => {});
        });
      }
    })
    .catch(() => {});

  return () => {
    disposed = true;
    for (const r of removers) r();
  };
}
