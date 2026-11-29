#!/usr/bin/env bash
# Запуск показа: сервер + хром без запроса разрешения на звук
cd "$(dirname "$0")"

if ! curl -s --max-time 2 http://localhost:8080/api/health > /dev/null; then
  nohup node server/index.mjs > /tmp/tsar-gory-server.log 2>&1 &
  sleep 2
fi

STAGE="${STAGE:-http://localhost:8080/stage}"
OP="${OP:-http://localhost:8080/operator}"

chromium --autoplay-policy=no-user-gesture-required --app="$STAGE" --start-fullscreen --window-size=1920,1080 > /dev/null 2>&1 &
sleep 1
chromium --autoplay-policy=no-user-gesture-required --app="$OP" --window-size=1400,900 > /dev/null 2>&1 &

echo "сцена: $STAGE"
echo "пульт: $OP"
