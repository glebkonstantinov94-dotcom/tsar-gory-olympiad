import { useEffect, useRef, useState } from 'react'
import type { GameState } from '../lib/socket'

let manifestCache: Record<string, { file: string; dur: number }> | null = null

async function loadManifest() {
  if (manifestCache) return manifestCache
  try {
    const r = await fetch('/media/voice/manifest.json')
    const j = await r.json()
    manifestCache = j.cues || {}
  } catch {
    manifestCache = {}
  }
  return manifestCache!
}

function cueId(state: GameState): string | null {
  switch (state.phase) {
    case 'briefing':
    case 'rules':
    case 'team_intro':
    case 'round_intro':
    case 'card':
    case 'reveal':
    case 'results':
    case 'stop':
      return state.phase
    case 'turn':
      return `turn-${state.card?.no || '01'}`
    default:
      return null
  }
}

export default function AudioEngine({ state, muted }: { state: GameState; muted: boolean }) {
  const voiceRef = useRef<HTMLAudioElement | null>(null)
  const ambRef = useRef<HTMLAudioElement | null>(null)
  const lastCue = useRef<string | null>(null)
  const [unlocked, setUnlocked] = useState(false)

  useEffect(() => {
    const amb = new Audio('/media/audio/ambience.mp3')
    amb.loop = true
    amb.volume = 0.16
    ambRef.current = amb
    const v = new Audio()
    v.volume = 1
    voiceRef.current = v
    const host = document.getElementById('audio-host')
    host?.appendChild(amb)
    host?.appendChild(v)
    return () => {
      amb.pause()
      v.pause()
      amb.remove()
      v.remove()
    }
  }, [])

  // разблокировка звука первым кликом
  useEffect(() => {
    const unlock = async () => {
      try {
        await ambRef.current?.play()
        ambRef.current!.volume = muted ? 0 : 0.16
      } catch {}
      setUnlocked(true)
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  useEffect(() => {
    if (!ambRef.current) return
    ambRef.current.volume = muted ? 0 : 0.16
    if (voiceRef.current) voiceRef.current.volume = muted ? 0 : 1
  }, [muted])

  useEffect(() => {
    if (!state || muted || !unlocked) return
    const id = cueId(state)
    if (!id || id === lastCue.current) return
    ;(async () => {
      const m = await loadManifest()
      const cue = m[id]
      if (!cue || !voiceRef.current) return
      const v = voiceRef.current
      v.src = cue.file
      v.currentTime = 0
      try {
        await v.play()
        lastCue.current = id
        if (ambRef.current) ambRef.current.volume = 0.05
        v.onended = () => {
          if (ambRef.current) ambRef.current.volume = muted ? 0 : 0.16
        }
      } catch {}
    })()
  }, [state?.phase, state?.cardIndex, muted, unlocked])

  return null
}

export function AudioHost() {
  return <div id="audio-host" style={{ display: 'none' }} />
}

export function SoundGate() {
  const [off, setOff] = useState(false)
  useEffect(() => {
    const hide = () => setOff(true)
    window.addEventListener('pointerdown', hide)
    window.addEventListener('keydown', hide)
    return () => {
      window.removeEventListener('pointerdown', hide)
      window.removeEventListener('keydown', hide)
    }
  }, [])
  if (off) return null
  return (
    <div className="sound-gate">
      <div className="sound-gate-inner">
        <span className="eyebrow gold">звук</span>
        <span className="sound-gate-text">нажмите, чтобы включить</span>
      </div>
    </div>
  )
}
