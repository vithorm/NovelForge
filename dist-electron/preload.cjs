"use strict";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('novelforgeDesktop', {
    isDesktop: true,
    selectDirectory: () => ipcRenderer.invoke('nf:select-directory'),
    openFileDialog: (filters) => ipcRenderer.invoke('nf:open-file-dialog', filters),
    saveFileDialog: (defaultName, base64Data) => ipcRenderer.invoke('nf:save-file-dialog', defaultName, base64Data),
    getAppPaths: () => ipcRenderer.invoke('nf:get-app-paths'),
});
