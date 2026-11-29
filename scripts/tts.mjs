#!/usr/bin/env node
/**
 * Генерация реплик ведущего.
 *
 *   node scripts/tts.mjs            — только отсутствующие файлы
 *   node scripts/tts.mjs --force    — перегенерировать всё
 *   node scripts/tts.mjs --only briefing,reveal
 *
 * Провайдер задаётся в server/content/presenter.script.json → voice.provider
 *   piper      — локально, офлайн, без аккаунта
 *   elevenlabs — ключ ELEVENLABS_API_KEY в .env (не работает из РФ без VPN)
 *   yandex     — YANDEX_TTS_KEY + YANDEX_FOLDER_ID в .env
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const SCRIPT = JSON.parse(readFileSync(path.join(ROOT, 'server/content/presenter.script.json'), 'utf8'))
const OUT = path.join(ROOT, 'assets/voice')
mkdirSync(OUT, { recursive: true })

const args = process.argv.slice(2)
const force = args.includes('--force')
const onlyArg = args.find((a) => a.startsWith('--only'))
const only = onlyArg ? (onlyArg.split('=')[1] || args[args.indexOf(onlyArg) + 1] || '').split(',') : null

/* ── .env ── */
const env = {}
const envFile = path.join(ROOT, '.env')
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/)
    if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '')
  }
}

const V = SCRIPT.voice

function piper(text, id) {
  const wav = path.join(OUT, `${id}.wav`)
  execFileSync(
    path.join(ROOT, 'tools/piper/piper'),
    ['--model', path.join(ROOT, `tools/voices/ru_RU-${V.piperVoice}-medium.onnx`), '--length_scale', String(V.lengthScale || 1), '--output_file', wav],
    { input: text, stdio: ['pipe', 'ignore', 'ignore'] },
  )
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-af', 'loudnorm=I=-18:TP=-2:LRA=9', '-ar', '44100', '-b:a', '160k', path.join(OUT, `${id}.mp3`)])
  execFileSync('rm', ['-f', wav])
}

async function elevenlabs(text, id, cue = {}) {
  const key = env.ELEVENLABS_API_KEY || process.env.ELEVENLABS_API_KEY
  if (!key) throw new Error('нет ELEVENLABS_API_KEY')
  const base = V.settings || { stability: 0.42, similarity_boost: 0.78, style: 0.25, use_speaker_boost: true }
  const settings = {
    ...base,
    ...(cue.style !== undefined ? { style: cue.style } : {}),
    ...(cue.stability !== undefined ? { stability: cue.stability } : {}),
  }
  const body = JSON.stringify({ text, model_id: 'eleven_multilingual_v2', voice_settings: settings })
  const tmp = path.join(OUT, `.${id}.req.json`)
  writeFileSync(tmp, body)
  const out = path.join(OUT, `${id}.mp3`)
  // пул прокси: ElevenLabs блокирует российские IP
  let proxies = []
  const poolFile = path.join(ROOT, 'scripts/proxies.txt')
  if (existsSync(poolFile)) {
    proxies = readFileSync(poolFile, 'utf8').split('\n').map((x) => x.trim()).filter(Boolean)
  }
  const envProxy = process.env.HTTPS_PROXY || process.env.https_proxy || env.HTTPS_PROXY || ''
  if (envProxy) proxies.unshift(envProxy)
  if (!proxies.length) proxies.push('')

  const baseArgs = [
    '-sS', '--fail', '--max-time', '30',
    '-X', 'POST',
    `https://api.elevenlabs.io/v1/text-to-speech/${V.elevenVoiceId}`,
    '-H', `xi-api-key: ${key}`,
    '-H', 'content-type: application/json',
    '-H', 'accept: audio/mpeg',
    '--data-binary', `@${tmp}`,
  ]

  let lastErr = ''
  let ok = false
  for (let attempt = 0; attempt < 2 && !ok; attempt++) {
    for (const proxy of proxies) {
      const args = [...baseArgs, '-o', out]
      if (proxy) args.unshift('--proxy', proxy)
      try {
        execFileSync('curl', args, { stdio: ['ignore', 'ignore', 'pipe'] })
        const buf = existsSync(out) ? readFileSync(out) : Buffer.alloc(0)
        if (buf.length > 2000 && buf[0] !== 0x3c) {
          ok = true
          break
        }
        lastErr = 'в ответе не аудио'
      } catch (e) {
        lastErr = String(e.stderr || '').slice(0, 160).replace(/\s+/g, ' ')
      }
    }
  }
  if (!ok) {
    execFileSync('rm', ['-f', tmp, out])
    throw new Error(`elevenlabs: не удалось синтезировать (${lastErr})`)
  }
  execFileSync('rm', ['-f', tmp])
  if (V.postProcess === 'show') {
    const processed = path.join(OUT, `.${id}.show.mp3`)
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error', '-i', out,
      '-af', 'highpass=f=85,lowpass=f=13000,equalizer=f=180:t=q:w=1:g=-2,equalizer=f=2800:t=q:w=1.1:g=2.5,acompressor=threshold=-18dB:ratio=3:attack=8:release=180,alimiter=limit=0.95,volume=1.05',
      '-ar', '44100', '-b:a', '160k', processed,
    ])
    execFileSync('mv', [processed, out])
  }
  if (!existsSync(out) || readFileSync(out).subarray(0, 5).toString().includes('<')) {
    throw new Error('elevenlabs: в ответе не аудио (вероятно, блокировка по IP)')
  }
}

async function yandex(text, id) {
  const key = env.YANDEX_TTS_KEY || process.env.YANDEX_TTS_KEY
  const folder = env.YANDEX_FOLDER_ID || process.env.YANDEX_FOLDER_ID
  if (!key) throw new Error('нет YANDEX_TTS_KEY')
  const res = await fetch('https://tts.api.cloud.yandex.net/speech/v1/tts:synthesize', {
    method: 'POST',
    headers: { Authorization: `Api-Key ${key}`, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      text,
      lang: 'ru-RU',
      voice: V.yandexVoice || 'filipp',
      format: 'mp3',
      sampleRateHertz: '48000',
      ...(folder ? { folderId: folder } : {}),
    }),
  })
  if (!res.ok) throw new Error(`yandex ${res.status}: ${(await res.text()).slice(0, 200)}`)
  writeFileSync(path.join(OUT, `${id}.mp3`), Buffer.from(await res.arrayBuffer()))
}

function duration(file) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file])
  return Number(String(out).trim())
}

const gen = { piper, elevenlabs, yandex }[V.provider]
if (!gen) throw new Error(`неизвестный провайдер: ${V.provider}`)

async function pool(items, size, fn) {
  const queue = [...items]
  const workers = Array.from({ length: size }, async () => {
    while (queue.length) {
      const item = queue.shift()
      await fn(item)
    }
  })
  await Promise.all(workers)
}

const manifestPath = path.join(OUT, 'manifest.json')
let manifest = {}
if (existsSync(manifestPath)) {
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8')).cues || {}
  } catch {}
}
let made = 0
const todo = SCRIPT.cues.filter((c) => (!only || only.includes(c.id)) && (force || !existsSync(path.join(OUT, `${c.id}.mp3`))))
const skip = SCRIPT.cues.filter((c) => (!only || only.includes(c.id)) && !todo.includes(c))

for (const cue of skip) {
  const file = path.join(OUT, `${cue.id}.mp3`)
  manifest[cue.id] = { file: `/media/voice/${cue.id}.mp3`, dur: Math.round(duration(file) * 1000) }
}

await pool(todo, 3, async (cue) => {
  await gen(cue.text, cue.id, cue)
  made++
  const file = path.join(OUT, `${cue.id}.mp3`)
  process.stdout.write(`.${cue.id} `)
})
process.stdout.write('\n')

for (const cue of todo) {
  const file = path.join(OUT, `${cue.id}.mp3`)
  if (existsSync(file)) manifest[cue.id] = { file: `/media/voice/${cue.id}.mp3`, dur: Math.round(duration(file) * 1000) }
}

writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ provider: V.provider, cues: manifest }, null, 2))
console.log(`готово: ${made} новых, всего ${Object.keys(manifest).length} реплик (${V.provider})`)
