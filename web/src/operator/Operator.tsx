import { useEffect, useState } from 'react'
import { useSocket, fmtTime } from '../lib/socket'
import './operator.css'

export default function Operator() {
  const { state, connected, op, remaining } = useSocket('operator')
  const [betAmount, setBetAmount] = useState(2)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!state) return
      const k = e.key.toLowerCase()
      if (e.code === 'Space') {
        e.preventDefault()
        op('advance')
      } else if (k === 'backspace') {
        e.preventDefault()
        op('back')
      } else if (k === 't') op('timer:start')
      else if (k === 'p') op('timer:pause')
      else if (k === 'h') op('hint')
      else if (['1', '2', '3', '0'].includes(k)) {
        op('award', { teamId: state.turn.id, points: Number(k) })
      } else if (k === 'r') op('reset')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [state, op])

  if (!state) return <div className="op-shell">подключение…</div>

  const c = state.card
  const phaseLabel: Record<string, string> = {
    welcome: 'заставка',
    briefing: 'ведущий',
    rules: 'правила',
    team_intro: 'экипажи',
    round_intro: 'этап',
    turn: 'чей ход',
    bet: 'ставка',
    card: 'дело открыто',
    reveal: 'раскрытие',
    results: 'итоги',
    stop: 'конец',
  }

  return (
    <div className="op-shell">
      <header className="op-head">
        <div>
          <div className="op-brand">ЦАРЬ ГОРЫ · ПУЛЬТ</div>
          <div className="op-phase">
            {phaseLabel[state.phase] || state.phase} · дело {c.no} из {String(c.total).padStart(2, '0')}
          </div>
        </div>
        <div className="op-status">
          <span className={connected ? 'ok' : 'bad'} />
          {connected ? 'связь' : 'нет связи'}
        </div>
      </header>

      <div className="op-grid">
        <section className="op-main">
          <button className="op-advance" onClick={() => op('advance')}>
            <span className="key">ПРОБЕЛ</span>
            <span className="big">ДАЛЬШЕ</span>
            <span className="hint">следующий кадр</span>
          </button>

          <div className="op-row three">
            <button onClick={() => op('back')}>◀ назад</button>
            <button onClick={() => op('timer:start')} disabled={state.timer.running}>▶ таймер</button>
            <button onClick={() => op('timer:pause')} disabled={!state.timer.running}>⏸ пауза</button>
          </div>

          <div className="op-timer">
            <div className="op-timer-num">{fmtTime(remaining)}</div>
            <div className="op-timer-track">
              <div style={{ width: `${state.timer.durationMs ? (remaining / state.timer.durationMs) * 100 : 0}%` }} />
            </div>
            <button className="link" onClick={() => op('timer:reset', { seconds: 90 })}>сброс 90 с</button>
          </div>

          <div className="op-block">
            <div className="op-label">баллы · команда «{state.turn.name}»</div>
            <div className="op-row four">
              <button className="pts-3" onClick={() => op('award', { teamId: state.turn.id, points: 3 })}>+3 точно</button>
              <button className="pts-1" onClick={() => op('award', { teamId: state.turn.id, points: 1 })}>+1 место</button>
              <button className="pts-0" onClick={() => op('award', { teamId: state.turn.id, points: 0 })}>0 мимо</button>
              <button className="ghost" onClick={() => op('award:undo', { teamId: state.turn.id })}>отменить</button>
            </div>
          </div>

          <div className="op-block">
            <div className="op-label">подсказки · {state.hints}/{state.maxHints}</div>
            <button className="ghost wide" onClick={() => op('hint')}>дать подсказку (H)</button>
          </div>

          <div className="op-block">
            <div className="op-label">финальная ставка</div>
            <div className="op-row four">
              {[0, 1, 2, 3].map((n) => (
                <button key={n} className={betAmount === n ? 'active' : ''} onClick={() => { setBetAmount(n); op('bet:set', { teamId: state.turn.id, amount: n }) }}>
                  {n}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="op-side">
          <div className="op-label">табло</div>
          <div className="op-teams">
            {state.teams.map((t) => (
              <div className="op-team" key={t.id}>
                <span className="dot" style={{ background: t.color }} />
                <input
                  className="name"
                  defaultValue={t.name}
                  onBlur={(e) => op('teams:rename', { id: t.id, name: e.target.value })}
                  onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                />
                <span className="score">{t.score}</span>
                <span className="mini">
                  <button onClick={() => op('award', { teamId: t.id, points: 1 })}>+1</button>
                  <button onClick={() => op('award:undo', { teamId: t.id })}>−</button>
                </span>
              </div>
            ))}
          </div>

          <div className="op-label" style={{ marginTop: 26 }}>кадр дела</div>
          <div className="op-card">
            <div className="op-card-no">№ {c.no}</div>
            <div className="op-card-name">{c.person.name} {c.person.first}</div>
            <div className="op-card-role">{c.role}</div>
            <div className="op-card-fields">
              {c.fields.map((f, i) => (
                <div key={i} className="op-field">
                  <span className="l">{f.label}</span>
                  <span className="v">{f.value}</span>
                </div>
              ))}
            </div>
          </div>

          {state.answer && (
            <div className="op-answer">
              <div className="op-answer-label">ответ · только для оператора</div>
              {state.answer.isPhoto ? (
                <div className="op-answer-photo">ошибка на фотографии</div>
              ) : (
                <>
                  <div className="op-answer-wrong">{state.answer.error}</div>
                  <div className="op-answer-right">верно: {state.answer.correct}</div>
                </>
              )}
              <div className="op-answer-explain">{state.answer.explain}</div>
            </div>
          )}

          <div className="op-label" style={{ marginTop: 26 }}>сцены</div>
          <div className="op-scenes">
            {['welcome', 'briefing', 'rules', 'team_intro', 'round_intro', 'turn', 'card', 'reveal', 'results'].map((p) => (
              <button key={p} className={state.phase === p ? 'active' : ''} onClick={() => op('phase', { phase: p })}>
                {p}
              </button>
            ))}
          </div>

          <div className="op-label" style={{ marginTop: 26 }}>орион · голосовой ассистент</div>
          <div className="op-row">
            <button onClick={() => op('assistant:on')} disabled={!state.assistantReady}>включить слух</button>
            <button className="ghost" onClick={() => op('assistant:off')}>выключить</button>
          </div>
          <div className="op-row">
            <input
              className="op-ask"
              placeholder="вопрос текстом…"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const v = (e.target as HTMLInputElement).value.trim()
                  if (v) op('assistant:ask', { text: v })
                  ;(e.target as HTMLInputElement).value = ''
                }
              }}
            />
          </div>
          <div className="op-note" style={{ marginTop: 8 }}>
            {state.assistantReady ? `состояние: ${state.assistant?.status || 'idle'}` : 'модели ещё загружаются'}
            {state.lastHeard ? ` · услышал: «${state.lastHeard}»` : ''}
          </div>

          <div className="op-label" style={{ marginTop: 26 }}>порядок команд</div>
          <div className="op-note" style={{ marginTop: 0, marginBottom: 8 }}>
            {state.order.map((id) => state.teams.find((t) => t.id === id)?.name).join(' → ')}
          </div>
          <div className="op-row">
            <button onClick={() => op('order:shuffle')}>перемешать порядок</button>
          </div>

          <div className="op-row" style={{ marginTop: 18 }}>
            <button className="ghost" onClick={() => op('reset')}>сброс партии (R)</button>
          </div>

          <div className="op-note">{state.content?.sourceNote}</div>
        </section>
      </div>
    </div>
  )
}
