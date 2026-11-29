import { useSocket, fmtTime } from '../lib/socket'
import './team.css'

export default function Team({ teamId }: { teamId: string }) {
  const { state, connected } = useSocket('team', teamId)
  if (!state) return <Center text={connected ? 'связь…' : 'нет связи с бортом'} />

  const me = state.teams.find((t) => t.id === teamId)
  const isMyTurn = state.turn.id === teamId
  const c = state.card

  return (
    <div className="team-shell">
      <header className="team-head">
        <div className="team-me">
          <span className="dot" style={{ background: me?.color }} />
          {me?.name}
        </div>
        <div className="team-score">{me?.score ?? 0}</div>
      </header>

      <main className="team-main">
        {state.phase === 'welcome' || state.phase === 'briefing' || state.phase === 'rules' || state.phase === 'team_intro' || state.phase === 'round_intro' ? (
          <Center text={isMyTurn ? 'скоро ваш ход' : 'ждём начала этапа'} />
        ) : isMyTurn ? (
          <>
            <div className="team-label">дело № {c.no} · ваш ход</div>
            <div className="team-name-big">{c.person.name}</div>
            <div className="team-first">{c.person.first}</div>
            <div className="team-timer">{fmtTime(state.timer.running ? (state.timer.endsAt || 0) - state.serverNow : state.timer.remainingMs)}</div>
            <div className="team-fields">
              {c.fields.map((f, i) => (
                <div key={i} className="team-field">
                  <div className="l">{f.label}</div>
                  <div className="v">{f.value}</div>
                </div>
              ))}
            </div>
            <p className="team-hint-note">Найдите ошибку и назовите правильный вариант. Подсказок: {state.maxHints - state.hints}.</p>
          </>
        ) : (
          <Center text={`ход команды «${state.turn.name}»`} />
        )}
      </main>
    </div>
  )
}

function Center({ text }: { text: string }) {
  return (
    <div className="team-center">
      <div className="team-inf">∞</div>
      <div className="team-center-text">{text}</div>
    </div>
  )
}
