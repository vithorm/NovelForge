interface ElectronContextBridge {
  exposeInMainWorld(apiKey: string, api: Record<string, unknown>): void;
}

interface ElectronIpcRenderer {
  invoke(channel: string, ...args: unknown[]): Promise<unknown>;
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { contextBridge, ipcRenderer } = require('electron') as {
  contextBridge: ElectronContextBridge;
  ipcRenderer: ElectronIpcRenderer;
};

contextBridge.exposeInMainWorld('novelforgeDesktop', {
  isDesktop: true,
  selectDirectory: (): Promise<string | null> =>
    ipcRenderer.invoke('nf:select-directory') as Promise<string | null>,
  openFileDialog: (filters?: Array<{ name: string; extensions: string[] }>) =>
    ipcRenderer.invoke('nf:open-file-dialog', filters),
  saveFileDialog: (defaultName: string, base64Data: string) =>
    ipcRenderer.invoke('nf:save-file-dialog', defaultName, base64Data),
  getAppPaths: () => ipcRenderer.invoke('nf:get-app-paths'),
});
