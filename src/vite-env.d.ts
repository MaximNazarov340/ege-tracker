/// <reference types="vite/client" />
interface Window {
  electronAPI?: {
    chooseFolder: () => Promise<string | null>;
    deviceId: () => Promise<string>;
    scanFolder: (folder: string) => Promise<{ counts: number[]; files: number; uniqueFiles: number; duplicates: number; covered: number; solutions: Array<{ task: number; hash: string; name: string; path: string }> }>;
    loadResults: () => Promise<unknown[]>;
    saveResults: (results: unknown[]) => Promise<boolean>;
    loadManual: () => Promise<number[]>;
    saveManual: (values: number[]) => Promise<boolean>;
    exportPdf: (report: unknown) => Promise<string | null>;
  };
}
