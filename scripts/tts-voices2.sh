#!/usr/bin/env bash
# Сравнение голосов: сухой + «радиосвязь»
set -u
KEY="sk_ef5b83edec3159e504633176923b5858f2f8b7f5bbf25e5d"
OUT="$HOME/Work/tsar-gory/samples/voice2"
mkdir -p "$OUT"
TEXT="Земля — борту. Слышу вас хорошо. В архиве восемь дел, и ни одна запись не в порядке: патогенез, атеросклероз, кафедра. Начинаем проверку."
PROXIES="120.136.23.176:8800"

# name|voice_id
VOICES="01_deniel|y0RLnxlYEbYtNjhcMVmG
02_dmitry_suvorov|2PsmHaHUAUQ67sVuSUUe
03_dima_cernousov|NZF355FjIDPNa1NAVbvS
04_artemiy|8jZuc16g7EAxSX50j836
05_book_reader|LoUhJTipfY14nZ07pnKn
06_kup_natural|RjY1wx8VeYo2R2WFDXfX
07_artem_calm|OXHBWxlV15fpy3N8b9Y6
08_andrey|3718JxaJiHCU8vMKUD7q
09_alexei|AcvYIdxAokX5Ipfbi2t0
10_wladimir|Ep3Y4SsCIRz1gD3edazw"

python3 - "$TEXT" > /tmp/tts_body2.json <<'PY'
import json,sys
print(json.dumps({
  "text": sys.argv[1],
  "model_id": "eleven_multilingual_v2",
  "voice_settings": {"stability": 0.45, "similarity_boost": 0.8, "style": 0.3, "use_speaker_boost": True}
}, ensure_ascii=False))
PY

while IFS='|' read -r name vid; do
  [ -z "$name" ] && continue
  ok=0
  for p in $PROXIES; do
    code=$(curl -s -o "$OUT/$name.mp3" -w "%{http_code}" --max-time 70 \
      --proxy "$p" \
      -X POST "https://api.elevenlabs.io/v1/text-to-speech/$vid" \
      -H "xi-api-key: $KEY" -H "content-type: application/json" -H "accept: audio/mpeg" \
      --data-binary @/tmp/tts_body2.json)
    if [ "$code" = "200" ] && [ -s "$OUT/$name.mp3" ]; then ok=1; break; fi
  done
  if [ "$ok" = "1" ]; then
    # радиоверсия
    ffmpeg -y -loglevel error -i "$OUT/$name.mp3" \
      -f lavfi -i "anoisesrc=d=30:c=white:a=0.012" \
      -filter_complex "[0:a]highpass=f=170,lowpass=f=5200,acompressor=threshold=-20dB:ratio=3:attack=6:release=140[a];[a][1:a]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.92,volume=1.15[out]" \
      -map "[out]" -ar 44100 -b:a 160k "$OUT/${name}_radio.mp3"
    echo "OK $name"
  else
    echo "FAIL $name"
  fi
done <<< "$VOICES"
