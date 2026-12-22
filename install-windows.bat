@echo off
chcp 65001 >nul
title ЕГЭ · Трекер — установка
cd /d "%~dp0"

echo ==========================================
echo   ЕГЭ · Трекер — автоматическая установка
echo ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ОШИБКА] Node.js не найден.
  echo Скачай LTS-версию: https://nodejs.org/en/download
  echo Установи и запусти этот файл снова.
  pause
  exit /b 1
)

echo [1/3] Node.js найден:
node --version
echo.

echo [2/3] Устанавливаю зависимости...
call npm.cmd install
if errorlevel 1 (
  echo [ОШИБКА] Не удалось установить зависимости.
  pause
  exit /b 1
)
echo.

echo [3/3] Собираю приложение...
call npm.cmd run build
if errorlevel 1 (
  echo [ОШИБКА] Сборка не удалась.
  pause
  exit /b 1
)
echo.

echo Готово. Запускаю приложение...
call npm.cmd start
pause
