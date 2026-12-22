#!/bin/bash
set -e
cd "$(dirname "$0")"

echo "=========================================="
echo "  ЕГЭ · Трекер — автоматическая установка"
echo "=========================================="

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js не найден. Установи LTS-версию: https://nodejs.org/en/download"
  exit 1
fi

echo "[1/3] Node.js: $(node --version)"
echo "[2/3] Устанавливаю зависимости..."
npm install
echo "[3/3] Собираю приложение..."
npm run build
echo "Запускаю приложение..."
npm start
