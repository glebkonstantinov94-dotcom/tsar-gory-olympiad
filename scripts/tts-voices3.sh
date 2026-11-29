#!/usr/bin/env bash
# Партия «как в шоу»: глубокий дикторский голос + обработка эфира
set -u
KEY="sk_ef5b83edec3159e504633176923b5858f2f8b7f5bbf25e5d"
OUT="$HOME/Work/tsar-gory/samples/voice3"
mkdir -p "$OUT"
TEXT="Восемь дел. Восемь человек. И ни одна запись не в порядке. Земля — борту: начинаем проверку."
PROXIES="$(cat /tmp/opencode/good1.txt | tr '\n' ' ')"

VOICES="01_maxim_premium|SkGOoi8yfK3ONMNKMKj0
02_nikolai_cinematic|FdDRUc9rNHCcx1AeKuej
03_nester_commander|pM78bgjPVk0JXtaEnFoj
04_vishevski|Jy9A3l4WDp3IWeJMxJaW
05_fuad|dWNEQ4rqRY6thcusuDyq
06_vasko|Vl27Cllkuw8BhyPqus2n
07_pavel|YILdspG9O4oyV8PkWY3x
08_egor|BXpVl3OTz6ZGDqlYtXXB"

python3 - "$TEXT" > /tmp/tts_body3.json <<'PY'
import json,sys
print(json.dumps({
  "text": sys.argv[1],
  "model_id": "eleven_multilingual_v2",
  "voice_settings": {"stability": 0.5, "similarity_boost": 0.85, "style": 0.2, "use_speaker_boost": True}
}, ensure_ascii=False))
PY

while IFS='|' read -r name vid; do
  [ -z "$name" ] && continue
  ok=0
  for attempt in 1 2 3; do
    for p in $PROXIES; do
      code=$(curl -s -o "$OUT/$name.mp3" -w "%{http_code}" --max-time 60 \
        --proxy "$p" \
        -X POST "https://api.elevenlabs.io/v1/text-to-speech/$vid" \
        -H "xi-api-key: $KEY" -H "content-type: application/json" -H "accept: audio/mpeg" \
        --data-binary @/tmp/tts_body3.json)
      if [ "$code" = "200" ] && [ -s "$OUT/$name.mp3" ]; then ok=1; break 2; fi
      echo "   $code $p $name"
    done
  done
  if [ "$ok" = "1" ]; then
    ffmpeg -y -loglevel error -i "$OUT/$name.mp3" \
      -af "equalizer=f=110:t=q:w=1.2:g=3,equalizer=f=3200:t=q:w=1.5:g=1.5,acompressor=threshold=-18dB:ratio=4:attack=8:release=180,aecho=0.9:0.22:52:0.12,alimiter=limit=0.94,volume=1.1" \
      -ar 44100 -b:a 160k "$OUT/${name}_show.mp3"
    echo "OK $name"
  else
    echo "FAIL $name"
  fi
done <<< "$VOICES"
