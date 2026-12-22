import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electronAPI', {
  chooseFolder: () => ipcRenderer.invoke('choose-folder') as Promise<string | null>,
  deviceId: () => ipcRenderer.invoke('device-id') as Promise<string>,
  scanFolder: (folder: string) => ipcRenderer.invoke('scan-folder', folder) as Promise<{ counts: number[]; files: number; covered: number }>,
  loadResults: () => ipcRenderer.invoke('load-results') as Promise<unknown[]>,
  loadManual: () => ipcRenderer.invoke('load-manual') as Promise<number[]>,
  saveManual: (values: number[]) => ipcRenderer.invoke('save-manual', values) as Promise<boolean>,
  saveResults: (results: unknown[]) => ipcRenderer.invoke('save-results', results) as Promise<boolean>,
  exportPdf: (report: unknown) => ipcRenderer.invoke('export-pdf', report) as Promise<string | null>
});