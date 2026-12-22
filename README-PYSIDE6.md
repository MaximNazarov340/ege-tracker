# ЕГЭ · Трекер — нативный PySide6

Новая нативная версия с тёмным bento-grid. Кастомные donut, bar chart, градиентная карточка, checklist и timeline рисуются через `QPainter` в `paintEvent()`; графики не используют QChart/QProgressBar.

## Установка и запуск Windows

```powershell
cd "C:\Users\maxim\AppData\Roaming\CherryStudio\Data\Agents\system\2026-12-21\a153477f-300a-4e5b-a98a-5a58d73dd139"
py -m venv .venv-pyside
.\.venv-pyside\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
python main.py
```

Если PowerShell блокирует активацию venv, запуск без активации:

```powershell
.\.venv-pyside\Scripts\python.exe -m pip install -r requirements.txt
.\.venv-pyside\Scripts\python.exe main.py
```

## macOS

```bash
python3 -m venv .venv-pyside
source .venv-pyside/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
python main.py
```

## Данные

- Выбор папки и рекурсивное сканирование `.py` файлов `1.py`–`27.py` по SHA-256 и номеру задания.
- Ручной ввод количества сразу для нескольких заданий.
- Пробники и ручной прогресс сохраняются в `~/.ege-tracker/`.
- CSV экспортируется через диалог сохранения.

Electron-версия сохранена отдельно; основной запуск нативной версии — `python main.py`.
