import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';

const dataPath = () => path.join(app.getPath('userData'), 'exam-results.json');
const manualPath = () => path.join(app.getPath('userData'), 'manual-solutions.json');

async function readResults() {
  try { return JSON.parse(await fs.readFile(dataPath(), 'utf8')); }
  catch { return []; }
}
async function writeResults(results: unknown) { await fs.writeFile(dataPath(), JSON.stringify(results, null, 2), 'utf8'); }
async function readManual() {
  try { const data = await fs.readFile(manualPath(), 'utf8'); const parsed = JSON.parse(data); return Array.isArray(parsed) ? parsed : Array(27).fill(0); }
  catch { return Array(27).fill(0); }
}
async function writeManual(values: unknown) { await fs.writeFile(manualPath(), JSON.stringify(values, null, 2), 'utf8'); }

async function scanFolder(root: string) {
  const counts = Array.from({ length: 27 }, () => 0);
  const uniqueSolutions = new Set<string>();
  const solutions: Array<{ task: number; hash: string; name: string; path: string }> = [];
  let files = 0;
  let skipped = 0;
  async function walk(directory: string) {
    const entries = await fs.readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) { await walk(fullPath); continue; }
      const match = entry.isFile() ? entry.name.match(/^(\d+)\.py$/i) : null;
      if (!match) continue;
      const task = Number.parseInt(match[1], 10);
      if (task < 1 || task > 27) continue;
      try {
        const content = await fs.readFile(fullPath);
        const hash = crypto.createHash('sha256').update(content).digest('hex');
        files += 1;
        const identity = `${task}:${hash}`;
        if (uniqueSolutions.has(identity)) { skipped += 1; continue; }
        uniqueSolutions.add(identity);
        counts[task - 1] += 1;
        solutions.push({ task, hash, name: entry.name, path: fullPath });
      } catch { skipped += 1; }
    }
  }
  await walk(root);
  return { counts, files, uniqueFiles: solutions.length, duplicates: skipped, covered: counts.filter(Boolean).length, solutions };
}

function createWindow() {
  const win = new BrowserWindow({ width: 1440, height: 920, minWidth: 1100, minHeight: 720, backgroundColor: '#f4f7fb', webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false } });
  win.webContents.on('did-fail-load', (_event, code, description, url) => console.error('[renderer did-fail-load]', code, description, url));
  win.webContents.on('render-process-gone', (_event, details) => console.error('[renderer gone]', details));
  win.webContents.on('console-message', (_event, level, message, line, sourceId) => console.error(`[renderer ${level}] ${sourceId}:${line} ${message}`));
  win.webContents.on('did-finish-load', () => console.log('[renderer loaded]', win.webContents.getURL()));
  if (process.env.VITE_DEV_SERVER_URL) win.loadURL(process.env.VITE_DEV_SERVER_URL);
  else win.loadFile(path.join(__dirname, '../dist/index.html'));
}

app.whenReady().then(() => {
  const cacheRoot = path.join(app.getPath('userData'), 'chromium-cache');
  app.setPath('cache', cacheRoot);
  app.commandLine.appendSwitch('disk-cache-dir', cacheRoot);
  app.commandLine.appendSwitch('disable-gpu-shader-disk-cache');
  ipcMain.handle('choose-folder', async (event) => {
    const senderWindow = BrowserWindow.fromWebContents(event.sender);
    const result = senderWindow
      ? await dialog.showOpenDialog(senderWindow, { defaultPath: app.getPath('home'), properties: ['openDirectory', 'createDirectory'] })
      : await dialog.showOpenDialog({ defaultPath: app.getPath('home'), properties: ['openDirectory', 'createDirectory'] });
    return result.canceled ? null : (result.filePaths[0] ?? null);
  });
  ipcMain.handle('device-id', async () => {
    const idPath = path.join(app.getPath('userData'), 'device-id.txt');
    try { return (await fs.readFile(idPath, 'utf8')).trim(); }
    catch {
      const id = crypto.randomUUID();
      await fs.writeFile(idPath, id, 'utf8');
      return id;
    }
  });
  ipcMain.handle('scan-folder', async (_event, folder: string) => {
    try { return await scanFolder(folder); }
    catch (error) { throw new Error(`Не удалось просканировать папку: ${String(error)}`); }
  });
  ipcMain.handle('load-results', readResults);
  ipcMain.handle('load-manual', readManual);
  ipcMain.handle('save-manual', async (_event, values) => { await writeManual(values); return true; });
  ipcMain.handle('save-results', async (_event, results) => { await writeResults(results); return true; });
  ipcMain.handle('export-pdf', async (event, report) => {
    const senderWindow = BrowserWindow.fromWebContents(event.sender);
    if (!senderWindow) return null;
    const { filePath, canceled } = await dialog.showSaveDialog(senderWindow, { defaultPath: 'egehub-report.pdf', filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (canceled || !filePath) return null;
    const safe = (value: unknown) => String(value ?? '').replace(/[&<>\"']/g, char => ({ '&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;' }[char] ?? char));
    const rows = (report?.counts ?? []).map((count: number, index: number) => `<tr><td>Задание ${index + 1}</td><td>${count}</td></tr>`).join('');
    const exams = (report?.results ?? []).map((item: {date:string;score:number;comment:string}) => `<tr><td>${safe(item.date)}</td><td>${safe(item.score)} / 100</td><td>${safe(item.comment || '—')}</td></tr>`).join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;color:#17233b;padding:42px}h1{font-size:30px;margin:0 0 6px}h2{margin-top:30px;color:#4267ed}p{color:#66728a} .summary{display:flex;gap:12px;margin:24px 0}.card{background:#eef2ff;border-radius:12px;padding:16px;min-width:140px}.value{font-size:25px;font-weight:bold}.label{font-size:12px;color:#66728a}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{text-align:left;padding:10px;border-bottom:1px solid #dfe5ef}th{background:#eef2ff}</style></head><body><h1>ЕГЭ · Трекер</h1><p>Отчёт о подготовке · ${new Date().toLocaleDateString('ru-RU')}</p><div class="summary"><div class="card"><div class="value">${safe(report?.solved)}</div><div class="label">уникальных решений</div></div><div class="card"><div class="value">${safe(report?.covered)} / 27</div><div class="label">покрыто типов заданий</div></div><div class="card"><div class="value">${safe(report?.results?.length ?? 0)}</div><div class="label">пробников</div></div></div><h2>Решения по заданиям</h2><table><thead><tr><th>Номер задания</th><th>Количество</th></tr></thead><tbody>${rows}</tbody></table><h2>Пробники</h2><table><thead><tr><th>Дата</th><th>Балл</th><th>Комментарий</th></tr></thead><tbody>${exams || '<tr><td colspan="3">Пробники не добавлены</td></tr>'}</tbody></table></body></html>`;
    const reportWindow = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, sandbox: true } });
    await reportWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    const pdf = await reportWindow.webContents.printToPDF({ printBackground: true, pageSize: 'A4', margins: { marginType: 'default' } });
    await fs.writeFile(filePath, pdf); reportWindow.destroy(); return filePath;
  });
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });