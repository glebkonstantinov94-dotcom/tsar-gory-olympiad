#!/usr/bin/env bash
# аккуратный перезапуск сервера: убивает только процесс node server/index.mjs
cd "$(dirname "$0")"

for pid in $(pgrep -f "node server/index.mjs"); do
  cmd=$(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null)
  # пропускаем оболочки и сам скрипт
  case "$cmd" in
    "node server/index.mjs "*) kill "$pid" 2>/dev/null ;;
  esac
done

sleep 1
nohup node server/index.mjs > /tmp/tsar-gory-server.log 2>&1 &
sleep 1.5
curl -s http://localhost:8080/api/health && echo
