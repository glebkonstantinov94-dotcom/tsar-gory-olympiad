import express from 'express'
import { createServer } from 'node:http'
import { startLlm, isReady as aiReady, startListening, stopListening, askTyped, setEventHandler, setContext } from './assistant.mjs'
import { Server } from 'socket.io'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PORT = Number(process.env.PORT || 8080)

const content = JSON.parse(readFileSync(path.join(__dirname, 'content/stage1.questions.json'), 'utf8'))
const CARDS = content.cards

/* ─────────────── команды ─────────────── */

const TEAM_COLORS = ['#E4B04A', '#8FB8CE', '#C98A6B', '#9BAF8C']

const defaultTeams = () => [
  { id: 't1', name: 'КОСМОСТАРZ', faculty: '3 факультет', color: TEAM_COLORS[0], score: 0 },
  { id: 't2', name: 'РОСЗДРАВКОМИТЕТ', faculty: '4 факультет', color: TEAM_COLORS[1], score: 0 },
  { id: 't3', name: 'БЛЕДНЫЕ ТРЕПОНЕМЫ', faculty: '7 факультет', color: TEAM_COLORS[2], score: 0 },
  { id: 't4', name: 'РЕБЯТА БЕЗ ПАРКИНСОНА', faculty: '2 факультет', color: TEAM_COLORS[3], score: 0 },
]

/* порядок по конкурсу зрительских симпатий (на 25.12 — из результатов конкурса) */
const defaultOrder = ['t2', 't1', 't4', 't3']

const PHASES = [
  'welcome',
  'briefing',
  'rules',
  'team_intro',
  'round_intro',
  'turn',
  'bet',
  'card',
  'reveal',
  'results',
  'stop',
]

const PRESENTER = {
  briefing:
    'Борт на связи. Экипажи, добро пожаловать на VIII ежегодную экспедицию «Царь горы». Сегодня мы вскрываем архив.',
  rules:
    'Восемь дел. В каждом — один человек и ровно одна ошибка: на портрете или в записи. Ошибка одна, и правильный ответ тоже один.',
  team_intro: 'Четыре экипажа на борту. Порядок работы — по результатам конкурса зрительских симпатий.',
  round_intro: 'Первый этап. Архив экспедиции, сектор восемь. Дела запечатаны.',
  results: 'Этап закрыт. Баллы занесены в бортовой журнал.',
}

let state

function freshState() {
  return {
    phase: 'welcome',
    order: [...defaultOrder],
    cardIndex: 0,
    teams: defaultTeams(),
    hints: 0,
    timer: { durationMs: 0, running: false, endsAt: null, remainingMs: 0 },
    awards: {},
    lastAward: null,
    bet: { teamId: null, amount: 0, multiplier: 2 },
    presenter: { state: 'idle', line: '' },
    assistant: { status: 'idle', question: '', answer: '', audio: null },
    updatedAt: Date.now(),
  }
}
state = freshState()

const card = (i = state.cardIndex) => CARDS[Math.max(0, Math.min(i, CARDS.length - 1))]
const currentTurnTeam = () => {
  const id = state.order[state.cardIndex % state.order.length]
  return state.teams.find((t) => t.id === id) || state.teams[0]
}
const isBetCard = () => !!card().bet

const hintTexts = () => {
  const c = card()
  const err = c.fields.find((f) => f.error)
  return [
    c.hint1 || (c.errorType === 'photo' ? 'Ошибка на фотографии' : 'Ошибка в тексте'),
    c.hint2 || (c.errorType === 'photo' ? 'Присмотритесь к погонам' : `Строка: «${err ? err.label : ''}»`),
  ]
}

function setTimer(seconds) {
  state.timer = { durationMs: seconds * 1000, running: false, endsAt: null, remainingMs: seconds * 1000 }
}

function startTimer() {
  const t = state.timer
  if (t.running || t.remainingMs <= 0) return
  state.timer = { ...t, running: true, endsAt: Date.now() + t.remainingMs }
  touch()
}

function pauseTimer() {
  const t = state.timer
  if (!t.running) return
  const remaining = Math.max(0, (t.endsAt || 0) - Date.now())
  state.timer = { ...t, running: false, endsAt: null, remainingMs: remaining }
  touch()
}

/* ─────────────── переходы ─────────────── */

function setPhase(phase) {
  if (!PHASES.includes(phase)) return
  state.phase = phase

  const line = PRESENTER[phase]
  state.presenter = { ...state.presenter, line: line !== undefined ? line : state.presenter.line }

  switch (phase) {
    case 'turn':
      pauseTimer()
      state.hints = 0
      if (isBetCard()) {
        state.phase = 'bet'
      }
      break
    case 'bet':
      pauseTimer()
      break
    case 'card':
      state.presenter = { ...state.presenter, line: `Дело № ${card().no}. Вскрываю. Время пошло.` }
      setTimer(content.timePerCardSeconds)
      state.hints = 0
      // таймер стартует сразу: Орион произносит «время пошло»
      state.timer = { ...state.timer, running: true, endsAt: Date.now() + content.timePerCardSeconds * 1000 }
      break
    case 'reveal':
      pauseTimer()
      state.presenter = { ...state.presenter, line: 'Запись проверена. И вот что здесь не так.' }
      break
    case 'welcome':
      state = freshState()
      break
    default:
      break
  }
  touch()
}

function advance() {
  switch (state.phase) {
    case 'welcome':
      return setPhase('briefing')
    case 'briefing':
      return setPhase('rules')
    case 'rules':
      return setPhase('team_intro')
    case 'team_intro':
      return setPhase('round_intro')
    case 'round_intro':
      return setPhase('turn')
    case 'bet':
      return setPhase('card')
    case 'turn':
      return setPhase('card')
    case 'card':
      return setPhase('reveal')
    case 'reveal':
      if (state.cardIndex < CARDS.length - 1) {
        state.cardIndex += 1
        return setPhase('turn')
      }
      return setPhase('results')
    case 'results':
      return setPhase('stop')
    default:
      return
  }
}

function back() {
  switch (state.phase) {
    case 'stop':
      return setPhase('results')
    case 'results':
      state.cardIndex = CARDS.length - 1
      return setPhase('reveal')
    case 'reveal':
      return setPhase('card')
    case 'card':
      return setPhase(isBetCard() ? 'bet' : 'turn')
    case 'bet':
      return setPhase('turn')
    case 'turn':
      if (state.cardIndex > 0) {
        state.cardIndex -= 1
        return setPhase('reveal')
      }
      return setPhase('round_intro')
    case 'round_intro':
      return setPhase('team_intro')
    case 'team_intro':
      return setPhase('rules')
    case 'rules':
      return setPhase('briefing')
    case 'briefing':
      return setPhase('welcome')
    default:
      return
  }
}

/* ─────────────── представления ─────────────── */

function publicCard(c, reveal, forTeam = false) {
  const base = {
    id: c.id,
    no: c.no,
    difficulty: c.difficulty,
    errorType: c.errorType,
    bet: !!c.bet,
    person: c.person,
    role: c.role,
    portrait: c.portrait,
    portraitCredit: c.portraitCredit || 'портрет · фонд кафедры',
    ...(reveal && c.portraitReveal ? { portraitReveal: c.portraitReveal, portraitRevealCredit: c.portraitRevealCredit } : {}),
    fields: c.fields.map((f) => ({ label: f.label, value: f.value })),
    total: CARDS.length,
    index: state.cardIndex,
  }
  if (reveal) {
    base.fieldsReveal = c.fields
    base.reveal = c.reveal
    base.source = c.source
    base.photoError = c.photoError || null
  }
  return base
}

function timerView() {
  const t = state.timer
  return t.running ? { ...t, remainingMs: Math.max(0, (t.endsAt || 0) - Date.now()) } : { ...t }
}

function view(role) {
  const reveal = state.phase === 'reveal' || state.phase === 'results' || state.phase === 'stop'
  const c = card()
  const turn = currentTurnTeam()
  const v = {
    phase: state.phase,
    cardIndex: state.cardIndex,
    total: CARDS.length,
    teams: state.teams.map((t) => ({ id: t.id, name: t.name, faculty: t.faculty, color: t.color, score: t.score })),
    turn: { id: turn.id, name: turn.name, color: turn.color, faculty: turn.faculty },
    order: state.order,
    timer: timerView(),
    timeUp: state.timer.remainingMs <= 0 && !state.timer.running,
    hints: state.hints,
    maxHints: 2,
    bet: state.bet,
    presenter: state.presenter,
    assistant: state.assistant,
    lastHeard: state.lastHeard || '',
    assistantReady: aiReady(),
    hintText: state.hints > 0 ? hintTexts().slice(0, state.hints) : [],
    stage: { number: content.stageNumber, title: content.stageTitle, subtitle: content.stageSubtitle, verified: content.verifiedAgainstSource },
    card: publicCard(c, reveal),
    serverNow: Date.now(),
  }
  if (role === 'operator') {
    v.card = { ...publicCard(c, true), index: state.cardIndex, total: CARDS.length }
    v.answer = {
      isPhoto: c.errorType === 'photo',
      error: (c.fields.find((f) => f.error) || {}).error || '',
      correct: (c.fields.find((f) => f.error) || {}).correct || '',
      explain: (c.fields.find((f) => f.error) || {}).explain || c.reveal || '',
    }
    v.awards = state.awards
    v.lastAward = state.lastAward
    v.content = { verifiedAgainstSource: content.verifiedAgainstSource, sourceNote: content.sourceNote }
  }
  return v
}

function assistantEvent(evt) {
  if (evt.debug) {
    state.lastHeard = evt.text
    touch()
    return
  }
  state.assistant = { ...state.assistant, ...evt }
  if (evt.status === 'idle') state.assistant = { status: 'idle', question: '', answer: '', audio: null }
  touch()
}

function touch() {
  state.updatedAt = Date.now()
  broadcast()
}

function broadcast() {
  io.to('stage').emit('state', view('stage'))
  io.to('operator').emit('state', view('operator'))
  for (const t of state.teams) io.to(`team:${t.id}`).emit('state', view('team'))
}

/* ─────────────── сервер ─────────────── */

function applyOp(type, payload = {}) {
      switch (type) {
        case 'advance':
          advance()
          break
        case 'back':
          back()
          break
        case 'phase':
          setPhase(payload.phase)
          break
        case 'goto':
          state.cardIndex = Math.max(0, Math.min(payload.index | 0, CARDS.length - 1))
          setPhase(payload.phase || 'turn')
          break
        case 'timer:start':
          startTimer()
          break
        case 'timer:pause':
          pauseTimer()
          break
        case 'timer:reset': {
          const secs = payload.seconds ?? content.timePerCardSeconds
          state.timer = { durationMs: secs * 1000, running: false, endsAt: null, remainingMs: secs * 1000 }
          touch()
          break
        }
        case 'hint':
          if (state.hints < 2) {
            state.hints += 1
            touch()
          }
          break
        case 'award': {
          const { teamId: tid, points = 0 } = payload
          const team = state.teams.find((t) => t.id === tid)
          if (team) {
            team.score = Math.max(0, team.score + points)
            state.awards[`${state.cardIndex}:${tid}`] = points
            state.lastAward = { teamId: tid, points, cardIndex: state.cardIndex, at: Date.now() }
            touch()
          }
          break
        }
        case 'award:undo': {
          const { teamId: tid } = payload
          const key = `${state.cardIndex}:${tid}`
          const prev = state.awards[key]
          const team = state.teams.find((t) => t.id === tid)
          if (team && prev) {
            team.score = Math.max(0, team.score - prev)
            delete state.awards[key]
            state.lastAward = null
            touch()
          }
          break
        }
        case 'bet:set':
          state.bet = { ...state.bet, teamId: payload.teamId ?? currentTurnTeam().id, amount: Math.max(0, Math.min(3, payload.amount | 0)) }
          touch()
          break
        case 'presenter':
          state.presenter = { ...state.presenter, ...payload }
          touch()
          break
        case 'teams:rename': {
          const t = state.teams.find((x) => x.id === payload.id)
          if (t && payload.name) {
            t.name = String(payload.name).slice(0, 40)
            touch()
          }
          break
        }
        case 'order:shuffle': {
          const ids = state.teams.map((t) => t.id)
          for (let i = ids.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1))
            ;[ids[i], ids[j]] = [ids[j], ids[i]]
          }
          state.order = ids
          touch()
          break
        }
        case 'order:set':
          if (Array.isArray(payload.order) && payload.order.length === state.teams.length) {
            state.order = payload.order
            touch()
          }
          break
        case 'assistant:on':
          if (!aiReady()) throw new Error('модели ещё не готовы')
          startLlm().catch((e) => console.error('llm:', String(e)))
          startListening(assistantEvent)
          break
        case 'assistant:off':
          stopListening()
          assistantEvent({ status: 'idle' })
          break
        case 'assistant:ask':
          if (!aiReady()) throw new Error('модели ещё не готовы')
          startLlm()
            .then(() => askTyped(String(payload.text || '')))
            .catch((e) => assistantEvent({ status: 'error', error: String(e) }))
          break
        case 'reset':
          state = freshState()
          touch()
          break
        default:
          break
      }
}

const app = express()
const http = createServer(app)
const io = new Server(http, { cors: { origin: '*' } })

app.use('/media', express.static(path.join(ROOT, 'assets'), { maxAge: '1h' }))

const distDir = path.join(ROOT, 'web', 'dist')
if (existsSync(distDir)) app.use(express.static(distDir, { index: false, setHeaders: (res, filePath) => {
  if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-store')
} }))

app.get('/dev/op', (req, res) => {
  try {
    applyOp(String(req.query.type || ''), {
      index: req.query.index !== undefined ? Number(req.query.index) : undefined,
      phase: req.query.phase,
      points: req.query.points !== undefined ? Number(req.query.points) : undefined,
      amount: req.query.amount !== undefined ? Number(req.query.amount) : undefined,
      teamId: req.query.team,
      text: req.query.text,
    })
    res.json({ ok: true, phase: state.phase, card: state.cardIndex })
  } catch (e) {
    res.status(400).json({ error: String(e) })
  }
})

app.get('/api/health', (_req, res) => res.json({ ok: true, phase: state.phase }))
app.get('*', (_req, res) => {
  if (existsSync(path.join(distDir, 'index.html'))) {
    res.setHeader('Cache-Control', 'no-store')
    res.sendFile(path.join(distDir, 'index.html'))
  }
  else res.send('Клиент не собран. npm run build')
})

io.on('connection', (socket) => {
  let role = String(socket.handshake.query.role || 'stage')
  const teamId = String(socket.handshake.query.team || '')

  if (role === 'operator') socket.join('operator')
  else if (role === 'team' && teamId) socket.join(`team:${teamId}`)
  else {
    role = 'stage'
    socket.join('stage')
  }

  socket.emit('state', view(role))

  socket.on('op', (msg = {}, ack) => {
    if (role !== 'operator' && role !== 'stage') return ack?.({ error: 'forbidden' })
    try {
      applyOp(msg.type, msg.payload || {})
      ack?.({ ok: true })
    } catch (e) {
      ack?.({ error: String(e) })
    }
  })
})

setInterval(() => {
  if (state.timer.running && state.timer.endsAt) {
    const left = state.timer.endsAt - Date.now()
    io.emit('tick', { serverNow: Date.now(), remainingMs: Math.max(0, left) })
    if (left <= 0) {
      state.timer = { ...state.timer, running: false, endsAt: null, remainingMs: 0 }
      touch()
      io.emit('timer:done')
    }
  }
}, 250)

setEventHandler(assistantEvent)
setContext(() => {
  if (state.phase === 'welcome' || state.phase === 'briefing') return 'Олимпиада ещё не началась.'
  const c = card()
  return `Этап «Исправленному верить», дело № ${c.no} из ${CARDS.length}: ${c.person.name} ${c.person.first}, ${c.role}. Ошибку этого дела до раскрытия называть нельзя.`
})

if (aiReady()) {
  startLlm().catch((e) => console.error('llm:', String(e)))
  startListening(assistantEvent)
  console.log('  Орион: слух включён, жду слово «Орион»')
}

http.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  ЦАРЬ ГОРЫ · сервер:   http://localhost:${PORT}`)
  console.log(`  сцена:                http://localhost:${PORT}/stage`)
  console.log(`  оператор:             http://localhost:${PORT}/operator`)
  console.log(`  команды:              /team/t1 … /team/t4\n`)
})
