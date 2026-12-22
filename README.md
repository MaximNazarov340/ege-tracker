# ЕГЭ · Трекер

Десктопное приложение для анализа решений ЕГЭ по информатике и отслеживания результатов пробников.

## Архитектура

- **Electron** — окно приложения, системный диалог выбора папки, безопасный IPC и сохранение JSON.
- **React + TypeScript + Vite** — интерфейс и состояние экранов.
- **Recharts** — графики прогресса и динамики баллов.
- **Локальный сканер** — при выборе папки рекурсивно ищет только файлы вида `1.py`–`27.py`, включая `01.py`, `002.py`.
- **Хранилище пробников** — `exam-results.json` в системной папке Electron `app.getPath('userData')`.

## Быстрый запуск после скачивания

Windows: дважды нажми `install-windows.bat`.

macOS: открой Terminal в папке проекта и выполни `bash install-mac.command`.

Скрипты сами проверят Node.js, установят зависимости, соберут и запустят Electron-приложение. Для готового установщика скачай файл из раздела **Releases** на GitHub.

## Запуск в режиме разработки

Требуется Node.js 20 или новее.

```bash
npm install
npm run dev
```

В отдельном терминале запусти Electron с URL Vite. В PowerShell:

```powershell
$env:VITE_DEV_SERVER_URL="http://localhost:5173"
npx electron .
```

Для обычного запуска после сборки:

```bash
npm run build
npm start
```

## Бесплатная синхронизация между Windows и macOS

По умолчанию приложение работает локально и не требует аккаунта. Для синхронизации установи бесплатный проект Supabase:

1. Создай проект на [supabase.com](https://supabase.com).
2. В Supabase открой **Project Settings → API** и скопируй URL и `anon key`.
3. Скопируй `.env.example` в `.env` и заполни:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

4. В Supabase SQL Editor выполни содержимое `supabase-schema.sql`.
5. Перезапусти dev-сервер или пересобери приложение.
6. Открой в приложении **Аккаунт**, зарегистрируйся по email и паролю.

Приложение хранит в облаке только номер задания, SHA-256 хэш содержимого, имя файла и идентификатор устройства. Исходный код `.py` не загружается. Одинаковое содержимое на Mac и Windows будет одной записью, разные варианты одного задания — разными записями.

Без заполненного `.env` приложение продолжает работать в локальном режиме.

## Сборка для Windows и macOS

Перед сборкой настрой Supabase `.env`, затем выполни на соответствующей ОС:

Windows x64:

```powershell
npm.cmd run dist:win
```

macOS Apple Silicon (M1/M2/M3/M4):

```bash
npm run dist:mac-arm
```

macOS Intel:

```bash
npm run dist:mac-x64
```

macOS universal (если нужен один установщик для обоих типов Mac):

```bash
npm run build
npx electron-builder --mac dmg --universal
```

Файлы появятся в `release/`. Сборку macOS нужно запускать на macOS; Windows NSIS-установщик собирается в Windows.

## Windows PowerShell

Если `npm` блокируется ExecutionPolicy, используй `npm.cmd`. Сначала перейди в папку проекта с `package.json`:

```powershell
cd "ПУТЬ\К\ПРОЕКТУ"
npm.cmd install
npm.cmd run build
npm.cmd start
```

## Как работает сканирование

Выбери корневую папку. Приложение рекурсивно пройдёт по всем подпапкам и учтёт только `.py` файлы, имя которых состоит из числа от 1 до 27 и расширения `.py`. Например, `02.py` считается заданием 2, а `09.txt` игнорируется.
