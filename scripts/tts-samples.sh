#!/usr/bin/env bash
# генерация сэмплов голоса через прокси (RU IP блокируется ElevenLabs)
set -u
KEY="sk_ef5b83edec3159e504633176923b5858f2f8b7f5bbf25e5d"
OUT="$HOME/Work/tsar-gory/samples/voice"
mkdir -p "$OUT"
TEXT="Борт на связи. Экипажи, добро пожаловать на восьмую экспедицию «Царь горы». Сегодня мы работаем с архивом. Архив, как выяснилось, врал."
PROXIES="103.142.255.32:8080 112.198.128.171:8083 120.136.23.176:8800"

declare -A VOICES=(
  [alexei]="AcvYIdxAokX5Ipfbi2t0"
  [wladimir]="Ep3Y4SsCIRz1gD3edazw"
  [deniel]="y0RLnxlYEbYtNjhcMVmG"
  [andrey]="3718JxaJiHCU8vMKUD7q"
)

python3 - "$TEXT" > /tmp/tts_body.json <<'PY'
import json,sys
print(json.dumps({
  "text": sys.argv[1],
  "model_id": "eleven_multilingual_v2",
  "voice_settings": {"stability": 0.4, "similarity_boost": 0.8, "style": 0.35, "use_speaker_boost": True}
}, ensure_ascii=False))
PY

for name in "${!VOICES[@]}"; do
  vid="${VOICES[$name]}"
  ok=0
  for p in $PROXIES; do
    code=$(curl -s -o "$OUT/$name.mp3" -w "%{http_code}" --max-time 60 \
      --proxy "$p" \
      -X POST "https://api.elevenlabs.io/v1/text-to-speech/$vid" \
      -H "xi-api-key: $KEY" -H "content-type: application/json" -H "accept: audio/mpeg" \
      --data-binary @/tmp/tts_body.json)
    if [ "$code" = "200" ] && [ -s "$OUT/$name.mp3" ]; then ok=1; break; fi
  done
  if [ "$ok" = "1" ]; then
    dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT/$name.mp3")
    echo "OK $name ($vid) ${dur}s"
  else
    echo "FAIL $name"
  fi
done
