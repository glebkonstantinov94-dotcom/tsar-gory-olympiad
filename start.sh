#!/usr/bin/env bash
# ЦАРЬ ГОРЫ · запуск шоу-системы локально
set -e
cd "$(dirname "$0")"

if [ ! -d web/dist ]; then
  echo "· сборка клиента…"
  npm install --silent
  npm --prefix web install --silent
  npm --prefix web run build
fi

PORT="${PORT:-8080}"
echo
echo "  ЦАРЬ ГОРЫ · ЭКСПЕДИЦИЯ ∞"
echo "  ─────────────────────────────"
echo "  сцена:     http://localhost:${PORT}/stage"
echo "  оператор:  http://localhost:${PORT}/operator"
echo "  команды:   http://localhost:${PORT}/team/t1 … /team/t4"
echo
echo "  пробел — дальше, backspace — назад, T — таймер, H — подсказка"
echo
PORT="$PORT" node server/index.mjs
