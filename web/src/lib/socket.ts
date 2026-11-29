import { useEffect, useMemo, useRef, useState } from 'react'
import { io, Socket } from 'socket.io-client'

export type Phase =
  | 'welcome'
  | 'briefing'
  | 'rules'
  | 'team_intro'
  | 'round_intro'
  | 'turn'
  | 'bet'
  | 'card'
  | 'reveal'
  | 'results'
  | 'stop'

export type TeamInfo = { id: string; name: string; faculty?: string; color: string; score: number }

export type Field = {
  label: string
  value: string
  error?: string
  correct?: string
  explain?: string
}

export type CardView = {
  id: string
  no: string
  difficulty: number
  errorType: 'text' | 'photo'
  bet: boolean
  person: { name: string; first: string; years: string }
  role: string
  portrait: string
  portraitCredit: string
  portraitReveal?: string
  portraitRevealCredit?: string
  fields: Field[]
  total: number
  index: number
  fieldsReveal?: Field[]
  reveal?: string
  source?: string
  photoError?: { x: number; y: number; r: number; caption?: string } | null
}

export type GameState = {
  phase: Phase
  cardIndex: number
  total: number
  teams: TeamInfo[]
  turn: { id: string; name: string; color: string; faculty?: string }
  order: string[]
  timer: { durationMs: number; running: boolean; endsAt: number | null; remainingMs: number }
  hints: number
  maxHints: number
  hintText: string[]
  timeUp: boolean
  bet: { teamId: string | null; amount: number; multiplier: number }
  presenter: { state: string; line: string }
  stage: { number: string; title: string; subtitle: string; verified: boolean }
  card: CardView
  awards?: Record<string, number>
  lastAward?: { teamId: string; points: number; cardIndex: number } | null
  content?: { verifiedAgainstSource: boolean; sourceNote: string }
  answer?: { isPhoto: boolean; error: string; correct: string; explain: string }
  serverNow: number
}

export function useSocket(role: 'stage' | 'operator' | 'team', teamId?: string) {
  const [state, setState] = useState<GameState | null>(null)
  const [connected, setConnected] = useState(false)
  const [tickRemaining, setTickRemaining] = useState<number | null>(null)
  const socketRef = useRef<Socket | null>(null)

  useEffect(() => {
    const s = io('/', { query: { role, team: teamId || '' }, transports: ['websocket', 'polling'], reconnectionDelay: 400 })
    socketRef.current = s
    s.on('connect', () => setConnected(true))
    s.on('disconnect', () => setConnected(false))
    s.on('state', (st: GameState) => {
      setState(st)
      setTickRemaining(st.timer?.remainingMs ?? null)
    })
    s.on('tick', (t: { remainingMs: number }) => setTickRemaining(t.remainingMs))
    s.on('timer:done', () => setTickRemaining(0))
    return () => {
      s.close()
    }
  }, [role, teamId])

  const op = (type: string, payload: Record<string, unknown> = {}) =>
    new Promise<{ ok?: boolean; error?: string }>((resolve) => {
      socketRef.current?.emit('op', { type, payload }, (r: any) => resolve(r || {}))
    })

  const remaining = useMemo(() => (tickRemaining !== null ? tickRemaining : state?.timer?.remainingMs ?? 0), [tickRemaining, state])

  return { state, connected, op, remaining }
}

export function useFitScale(width = 1920, height = 1080) {
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / width, window.innerHeight / height))
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [width, height])
  return scale
}

export function fmtTime(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
