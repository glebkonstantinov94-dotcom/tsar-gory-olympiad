/**
 * Встроенный ассистент «Орион»: микрофон → распознавание → ответ → голос.
 * Всё локально: whisper.cpp, llama.cpp, Piper.
 */
import { spawn, execFile } from 'node:child_process'
import os from 'node:os'
import { writeFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const AI = path.join(ROOT, 'tools/ai')
const TMP = path.join(AI, 'tmp')
mkdirSync(TMP, { recursive: true })

const WHISPER = path.join(AI, 'whisper/build/bin/whisper-cli')
const WHISPER_MODEL = path.join(AI, 'ggml-small.bin')
const LLAMA_SERVER = path.join(AI, 'llama/build/bin/llama-server')
const LLAMA_MODEL = path.join(AI, 'qwen2.5-3b-q4.gguf')
const PIPER = path.join(ROOT, 'tools/piper/piper')
const PIPER_MODEL = path.join(ROOT, 'tools/voices/ru_RU-ruslan-medium.onnx')
const VOICE_DIR = path.join(ROOT, 'assets/voice')

const SYSTEM = `Ты — Орион, бортовой интеллект олимпиады по патологической физиологии «Царь горы».
Говоришь по-русски, коротко: одна-две фразы, не больше 30 слов.
Характер: спокойный военный лётчик с сухим чувством юмора. Без пафоса, без эмодзи, без списков.
Отвечаешь только на вопросы об олимпиаде и её правилах. Если спрашивают о медицине или о том, чего ты не знаешь — честно скажи, что это вне твоей компетенции, и предложи спросить у жюри.
Не выдумывай факты и цифры.
Никогда не называй правильный ответ текущего дела до раскрытия: если просят — отвечай, что архив запечатан до проверки. Можно объяснять правила, порядок, баллы и говорить об учёных в общем виде.

Правила этапа «Исправленному верить»:
- восемь дел, в каждом один человек и ровно одна ошибка: на портрете или в записи;
- на поиск 45 секунд;
- точное исправление — 3 балла, только место ошибки — 1 балл;
- две подсказки, каждая стоит один балл;
- если команда не справилась, следующая может забрать балл (перехват);
- последнее дело — со ставкой: можно поставить до трёх баллов и удвоить их.
- четыре команды, порядок определён жеребьёвкой.`

let server = null
let listening = false
let proc = null
let onEvent = () => {}

let contextFn = () => ''

export function setContext(fn) {
  contextFn = fn
}

export function setEventHandler(fn) {
  onEvent = fn
}

export function isReady() {
  return existsSync(WHISPER) && existsSync(WHISPER_MODEL) && existsSync(LLAMA_SERVER) && existsSync(LLAMA_MODEL) && existsSync(PIPER)
}

function emit(evt) {
  onEvent(evt)
}

/* ─────────── языковая модель ─────────── */

export async function startLlm() {
  if (server) return
  server = spawn(LLAMA_SERVER, [
    '-m', LLAMA_MODEL,
    '--port', '8090',
    '--ctx-size', '2048',
    '-t', String(Math.max(4, Math.min(8, os.cpus().length - 2))),
    '--no-webui',
    '-ngl', '0',
  ], { stdio: 'ignore' })

  // ждём, пока поднимется
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch('http://127.0.0.1:8090/health', { signal: AbortSignal.timeout(1000) })
      if (r.ok) return
    } catch {}
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('llama-server не поднялся')
}

async function ask(question) {
  const ctx = contextFn()
  const system = ctx ? `${SYSTEM}\n\nТекущее положение дел:\n${ctx}` : SYSTEM
  const prompt = `<|im_start|>system\n${system}<|im_end|>\n<|im_start|>user\n${question}<|im_end|>\n<|im_start|>assistant\n`
  const r = await fetch('http://127.0.0.1:8090/completion', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      prompt,
      n_predict: 90,
      temperature: 0.6,
      top_p: 0.9,
      stop: ['<|im_end|>', '<|im_start|>', '\n\n'],
      cache_prompt: true,
    }),
  })
  if (!r.ok) throw new Error('llm ' + r.status)
  const j = await r.json()
  return String(j.content || '').trim()
}

/* ─────────── голос ─────────── */

async function speak(text, id = 'live') {
  const wav = path.join(VOICE_DIR, `${id}.wav`)
  const mp3 = path.join(VOICE_DIR, `${id}.mp3`)
  await new Promise((res, rej) => {
    const p = spawn(PIPER, ['--model', PIPER_MODEL, '--length_scale', '1.02', '--output_file', wav])
    p.on('exit', (code) => (code === 0 ? res() : rej(new Error('piper ' + code))))
    p.stdin.write(text)
    p.stdin.end()
  })
  await new Promise((res, rej) => {
    execFile('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-af', 'highpass=f=85,lowpass=f=12000,acompressor=threshold=-18dB:ratio=3,alimiter=limit=0.95,volume=1.05', '-ar', '44100', '-b:a', '160k', mp3], (e) => (e ? rej(e) : res()))
  })
  execFile('rm', ['-f', wav])
  const dur = await new Promise((res) => {
    execFile('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp3], (_e, out) => res(Math.round(Number(out.trim()) * 1000)))
  })
  return { file: `/media/voice/${id}.mp3?t=${Date.now()}`, dur }
}

/* ─────────── распознавание ─────────── */

async function transcribe(wav) {
  const outBase = path.join(TMP, 'seg')
  await new Promise((res, rej) => {
    execFile(WHISPER, ['-m', WHISPER_MODEL, '-f', wav, '-l', 'ru', '-nt', '-otxt', '-of', outBase, '-t', '8'], (e) => (e ? rej(e) : res()))
  })
  const txt = existsSync(outBase + '.txt') ? readFileSync(outBase + '.txt', 'utf8') : ''
  execFile('rm', ['-f', outBase + '.txt', wav])
  return txt.replace(/\s+/g, ' ').trim()
}

/* ─────────── микрофон + VAD ─────────── */

const FRAME = 1600 // 100 мс при 16 кГц mono s16
const START_FRAMES = 2
const END_FRAMES = 18
const MAX_FRAMES = 150 // 15 секунд

function rms(buf) {
  let sum = 0
  const n = Math.floor(buf.length / 2)
  for (let i = 0; i < n; i++) {
    const v = buf.readInt16LE(i * 2) / 32768
    sum += v * v
  }
  return Math.sqrt(sum / Math.max(1, n))
}

function wavHeader(dataLen) {
  const h = Buffer.alloc(44)
  h.write('RIFF', 0)
  h.writeUInt32LE(36 + dataLen, 4)
  h.write('WAVE', 8)
  h.write('fmt ', 12)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(16000, 24)
  h.writeUInt32LE(32000, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(dataLen, 40)
  return h
}

export function startListening(events) {
  if (listening) return { ok: true }
  if (events) onEvent = events
  listening = true

  proc = spawn('ffmpeg', ['-loglevel', 'error', '-f', 'pulse', '-i', 'echo_cancel', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'])
  let buf = Buffer.alloc(0)
  let noise = 0.01
  let above = 0
  let silent = 0
  let frames = []
  let active = false

  proc.stdout.on('data', (chunk) => {
    buf = Buffer.concat([buf, chunk])
    while (buf.length >= FRAME) {
      const frame = buf.subarray(0, FRAME)
      buf = buf.subarray(FRAME)
      const level = rms(frame)
      noise = noise * 0.995 + level * 0.005
      const thr = Math.max(0.008, noise * 2.2)

      if (!active) {
        above = level > thr ? above + 1 : 0
        if (above >= START_FRAMES) {
          active = true
          frames = [frame]
          silent = 0
        }
      } else {
        frames.push(frame)
        silent = level < thr ? silent + 1 : 0
        if (silent >= END_FRAMES || frames.length >= MAX_FRAMES) {
          const pcm = Buffer.concat(frames)
          frames = []
          active = false
          above = 0
          if (pcm.length > FRAME * 8) handleSegment(pcm)
        }
      }
    }
  })

  proc.on('exit', () => {
    proc = null
    if (listening) {
      setTimeout(() => { if (listening && !proc) startListening() }, 1500)
    }
  })

  return { ok: true }
}

export function stopListening() {
  listening = false
  if (proc) {
    proc.kill('SIGKILL')
    proc = null
  }
}

let busy = false
let awaitingQuestion = 0
let handled = false

let speaking = false

async function handleSegment(pcm) {
  if (busy || speaking) return
  busy = true
  try {
    const wav = path.join(TMP, `seg-${Date.now()}.wav`)
    writeFileSync(wav, Buffer.concat([wavHeader(pcm.length), pcm]))
    const text = await transcribe(wav)
    try {
      const line = `[${new Date().toISOString()}] ${text}\n`
      const { appendFileSync } = await import('node:fs')
      appendFileSync(path.join(AI, 'assistant.log'), line)
    } catch {}
    if (!text) return
    handled = true
    emit({ debug: true, text })

    const norm = text.toLowerCase().replace(/[^\p{L}\s]/gu, ' ')
    const hadWake = /орион|арион|ориен|ориан|ореон|орино|арён|ориён|ариён|орин/.test(norm)
    const afterWake = hadWake ? (norm.replace(/.*?(орион|арион|ориен|ориан|ореон|орино|арён|ориён|ариён|орин)[а-я]*/s, '') || '').trim() : ''

    let question = ''
    if (hadWake && afterWake.length >= 3) {
      question = afterWake
    } else if (hadWake) {
      // услышали только «Орион» — ждём вопрос отдельной фразой
      awaitingQuestion = Date.now() + 15000
      emit({ status: 'listening' })
      setTimeout(() => { awaitingQuestion = 0; emit({ status: 'idle' }) }, 15000)
      return
    } else if (Date.now() < awaitingQuestion) {
      // вопрос без повторного имени — принимаем
      question = text.trim()
    } else {
      setTimeout(() => { handled = false; emit({ status: 'idle' }) }, 2200)
      return
    }

    awaitingQuestion = 0
    emit({ status: 'thinking', question })
    const answer = await ask(question)
    const a = await speak(answer)
    speaking = true
    emit({ status: 'speaking', question, answer, audio: a })
    setTimeout(() => {
      speaking = false
      emit({ status: 'idle' })
    }, a.dur + 1200)
  } catch (e) {
    emit({ status: 'error', error: String(e) })
    setTimeout(() => emit({ status: 'idle' }), 1500)
  } finally {
    busy = false
    if (!handled) emit({ status: 'idle' })
    handled = false
  }
}

/** Вопрос текстом (для проверки без микрофона) */
export async function askTyped(question) {
  onEvent({ status: 'thinking', question })
  const answer = await ask(question)
  const a = await speak(answer)
  onEvent({ status: 'speaking', question, answer, audio: a })
  setTimeout(() => onEvent({ status: 'idle' }), a.dur + 800)
  return { answer, audio: a }
}
