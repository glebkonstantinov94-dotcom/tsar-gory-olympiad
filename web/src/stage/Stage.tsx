import { useFitScale, useSocket, fmtTime, type GameState, type Field } from '../lib/socket'
import Backdrop from './Backdrop'
import Starfield from './Starfield'
import AudioEngine, { SoundGate, AudioHost } from './AudioEngine'
import Holo from './Holo'
import './stage.css'

export default function Stage() {
  const { state, remaining } = useSocket('stage')
  const scale = useFitScale()
  const muted = false

  return (
    <div className="deck-wrap">
      <div className="deck" style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>
        {!state ? (
          <div className="boot">
            <div className="boot-inf">∞</div>
            <div className="eyebrow">установка связи…</div>
          </div>
        ) : (
          <div className="scene-layer" key={`${state.phase}-${state.cardIndex}`}>
            <Scene state={state} remaining={remaining} />
          </div>
        )}
        <Backdrop />
        <AudioHost />
        {state && <AudioEngine state={state} muted={muted} />}
        <div className="grain" />
        <div className="vignette" />
        {state && state.assistant && state.assistant.status !== 'idle' && <AssistantView a={state.assistant} />}
        {state && state.assistant?.status === 'idle' && !window.location.search.includes("static") && <SoundGate />}
      </div>
    </div>
  )
}

function Scene({ state, remaining }: { state: GameState; remaining: number }) {
  switch (state.phase) {
    case 'welcome':
      return <Welcome />
    case 'briefing':
      return <Briefing state={state} />
    case 'rules':
      return <Rules state={state} />
    case 'team_intro':
      return <TeamIntro state={state} />
    case 'round_intro':
      return <RoundIntro state={state} />
    case 'turn':
      return <Turn state={state} />
    case 'bet':
      return <Bet state={state} />
    case 'card':
      return <Dossier state={state} reveal={false} remaining={remaining} />
    case 'reveal':
      return <Dossier state={state} reveal remaining={remaining} />
    case 'results':
      return <Results state={state} />
    case 'stop':
      return <Stop />
    default:
      return <Welcome />
  }
}

/* ─────────────────── 1. ЗАСТАВКА ─────────────────── */

function Welcome() {
  const PATH =
    'M 450 210 C 360 96, 176 96, 176 210 C 176 324, 360 324, 450 210 C 540 96, 724 96, 724 210 C 724 324, 540 324, 450 210 Z'
  return (
    <div className="scene welcome">
      <Starfield />
      <div className="orbit">
        <svg viewBox="0 0 900 420" fill="none">
          <path d={PATH} stroke="rgba(228,176,74,0.38)" strokeWidth="1.1" className="orbit-draw" />
          <path d={PATH} stroke="rgba(228,176,74,0.09)" strokeWidth="12" strokeLinecap="round" />
          <circle r="3.4" fill="#f7e3b6">
            <animateMotion dur="11s" repeatCount="indefinite" path={PATH} />
          </circle>
          <circle r="11" fill="rgba(228,176,74,0.14)">
            <animateMotion dur="11s" repeatCount="indefinite" path={PATH} />
          </circle>
        </svg>
      </div>
      <div className="welcome-block">
        <div className="eyebrow anim-fade" style={{ animationDelay: '.15s' }}>
          Олимпиада по патологической физиологии
        </div>
        <h1 className="display welcome-title anim-fade" style={{ animationDelay: '.35s' }}>
          Царь&nbsp;горы
        </h1>
        <div className="hairline welcome-rule anim-fade" style={{ animationDelay: '.7s' }} />
        <div className="welcome-sub anim-fade" style={{ animationDelay: '.85s' }}>
          <span>экспедиция</span>
          <span className="inf">∞</span>
        </div>
      </div>
      <div className="welcome-foot anim-fade" style={{ animationDelay: '1.1s' }}>
        <span>VIII ежегодная</span>
        <i />
        <span>25 декабря 2026</span>
        <i />
        <span>первый этап</span>
      </div>
    </div>
  )
}

/* ─────────────────── 2. ВЕДУЩИЙ ─────────────────── */

function Briefing({ state }: { state: GameState }) {
  return (
    <div className="scene briefing">
      <Starfield density={180} />
      <div className="briefing-grid" />
      <div className="presenter-head anim-fade">
        <span className="eyebrow gold">связь установлена</span>
        <h2 className="presenter-name">КОМАНДИР ОРИОН</h2>
        <span className="presenter-role">бортовой интеллект · экспедиция ∞</span>
      </div>
      <div className="holo-box anim-rise">
        <Holo mode={(state.presenter?.state as any) || 'idle'} height={600} />
      </div>
      <div className="presenter-line-wrap">
        <div className="presenter-line-rule" />
        <p className={`presenter-line ${state.presenter?.line ? '' : 'is-empty'}`}>
          {state.presenter?.line || 'Борт на связи. Экипажи, добро пожаловать на VIII экспедицию.'}
        </p>
      </div>
    </div>
  )
}

/* ─────────────────── 3. ПРАВИЛА ─────────────────── */

function Rules({ state }: { state: GameState }) {
  const rules = [
    ['01', 'Восемь дел', 'В каждом деле — один человек и одна ошибка: на портрете или в записи.'],
    ['02', '45 секунд', 'Время на поиск. Ошибка одна — как и правильный ответ.'],
    ['03', 'Три балла', 'Точное исправление — 3 балла. Только место ошибки — 1.'],
    ['04', 'Две подсказки', 'Каждая сужает поиск и стоит один балл.'],
    ['05', 'Перехват', 'Если команда не справилась, следующая может забрать 1 балл.'],
    ['06', 'Ставка', 'Последнее дело можно удвоить: команда ставит до трёх баллов.'],
  ]
  return (
    <div className="scene rules">
      <Starfield density={140} />
      <header className="scene-head">
        <div>
          <div className="eyebrow gold">этап {state.stage.number}</div>
          <h2 className="scene-title">{state.stage.title}</h2>
        </div>
        <div className="eyebrow rules-note">правила этапа</div>
      </header>
      <div className="rules-list">
        {rules.map(([n, t, d], i) => (
          <div className="rule-row anim-rise" key={n} style={{ animationDelay: `${0.1 + i * 0.08}s` }}>
            <div className="rule-num numeral">{n}</div>
            <div className="rule-title">{t}</div>
            <div className="rule-desc">{d}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ─────────────────── 4. ЭКИПАЖИ ─────────────────── */

function TeamIntro({ state }: { state: GameState }) {
  return (
    <div className="scene team-intro">
      <Starfield density={140} />
      <header className="scene-head">
        <div>
          <div className="eyebrow gold">экспедиция ∞ · состав</div>
          <h2 className="scene-title">Экипажи</h2>
        </div>
        <div className="scene-index numeral">{String(state.teams.length).padStart(2, '0')}</div>
      </header>
      <div className="team-row">
        {state.teams.map((t, i) => (
          <div className="team-card anim-rise" style={{ animationDelay: `${0.15 + i * 0.12}s` }} key={t.id}>
            <div className="team-glow" style={{ background: `radial-gradient(circle at 25% 85%, ${t.color}30, transparent 62%)` }} />
            <div className="team-num numeral">{String(i + 1).padStart(2, '0')}</div>
            <div className="team-badge" style={{ borderColor: `${t.color}66`, color: t.color }}>
              <span>{(t.faculty || '').replace(/[^0-9]/g, '') || '—'}</span>
              <small>фак</small>
            </div>
            <div className="team-card-body">
              <div className="team-name">{t.name}</div>
              <div className="team-status">
                <span className="dot" style={{ background: t.color }} />
                {t.faculty || 'к запуску готов'}
              </div>
            </div>
            <div className="team-color" style={{ background: `linear-gradient(90deg, ${t.color}, transparent)` }} />
          </div>
        ))}
      </div>
      <div className="scene-foot eyebrow">порядок определён жеребьёвкой</div>
    </div>
  )
}

/* ─────────────────── 5. ЭТАП ─────────────────── */

function RoundIntro({ state }: { state: GameState }) {
  return (
    <div className="scene round-intro">
      <Starfield density={200} />
      <div className="shadows">
        {Array.from({ length: 11 }).map((_, i) => (
          <div className="shadow-pillar" key={i} style={{ animationDelay: `${i * 0.14}s` }} />
        ))}
      </div>
      <div className="round-center">
        <div className="eyebrow gold anim-fade">этап {state.stage.number}</div>
        <h1 className="display round-title">Исправленному<br />верить</h1>
        <div className="hairline round-rule" />
        <p className="round-lead anim-fade" style={{ animationDelay: '.6s' }}>
          Восемь дел. В каждом — одна ошибка.
        </p>
      </div>
      <div className="round-corner left">
        <span className="eyebrow">дел в архиве</span>
        <span className="round-corner-val">{String(state.total).padStart(2, '0')}</span>
      </div>
      <div className="round-corner right">
        <span className="eyebrow">на поиск</span>
        <span className="round-corner-val">45 сек</span>
      </div>
    </div>
  )
}

/* ─────────────────── 6. ХОД ─────────────────── */

function Turn({ state }: { state: GameState }) {
  return (
    <div className="scene turn-scene">
      <Starfield density={170} />
      <div className="turn-center">
        <div className="eyebrow gold anim-fade">дело № {state.card.no} · ход</div>
        <h1 className="display turn-name anim-fade" style={{ animationDelay: '.12s', color: state.turn.color }}>
          {state.turn.name}
        </h1>
        <div className="turn-line" style={{ background: state.turn.color }} />
        <div className="turn-sub anim-fade" style={{ animationDelay: '.3s' }}>
          45 секунд · до 3 баллов · две подсказки
        </div>
      </div>
      <div className="turn-foot eyebrow">
        {state.card.bet ? 'финальное дело · ставка' : 'приготовиться к вскрытию дела'}
      </div>
    </div>
  )
}

/* ─────────────────── 7. СТАВКА ─────────────────── */

function Bet({ state }: { state: GameState }) {
  const amount = state.bet.amount
  return (
    <div className="scene bet-scene">
      <Starfield density={200} />
      <div className="bet-center">
        <div className="eyebrow gold anim-fade">финальное дело № {state.card.no}</div>
        <h1 className="display bet-title">Ставка</h1>
        <div className="bet-team" style={{ color: state.turn.color }}>{state.turn.name}</div>
        <div className="bet-amount">
          <span className="numeral">{amount}</span>
          <span className="eyebrow">балла на кону</span>
        </div>
        <p className="bet-note">Угадали — баллы удваиваются. Нет — уходят в архив.</p>
      </div>
    </div>
  )
}

/* ─────────────────── 8. ДЕЛО ─────────────────── */

function Dossier({ state, reveal, remaining }: { state: GameState; reveal: boolean; remaining: number }) {
  const c = state.card
  const fields: Field[] = reveal ? (c.fieldsReveal || c.fields) : c.fields
  const rem = reveal ? 0 : state.timer.running ? remaining : state.timer.remainingMs
  const pct = state.timer.durationMs ? Math.max(0, Math.min(1, rem / state.timer.durationMs)) : 0
  const errored = fields.find((f) => f.error)
  const photoErr = reveal ? c.photoError : null

  return (
    <div className={`scene dossier-scene ${reveal ? 'is-reveal' : ''}`}>
      <Starfield density={110} />
      <div className="frame" />

      <header className="dossier-head">
        <div className="dh-left">
          <span className="eyebrow gold">дело</span>
          <span className="dossier-no numeral">№ {c.no}</span>
        </div>
        <div className="dh-mid">
          <div className="dossier-dots">
            {Array.from({ length: c.total }).map((_, i) => (
              <i key={i} className={i < state.cardIndex ? 'done' : i === state.cardIndex ? 'now' : ''} />
            ))}
          </div>
        </div>
        <div className="dh-right">
          {reveal ? (
            <span className="dossier-checked eyebrow">запись проверена</span>
          ) : (
            <>
              <span className="eyebrow">время на ответ</span>
              <span className="dossier-timer numeral">{fmtTime(rem)}</span>
            </>
          )}
        </div>
      </header>

      <div className="timer-track">
        <div className="timer-fill" style={{ width: `${reveal ? 0 : pct * 100}%` }} />
      </div>

      {!reveal && state.timeUp && (
        <div className="time-up anim-fade">
          <span>время вышло</span>
        </div>
      )}

      {!reveal && state.hintText?.length > 0 && (
        <div className="hint-banner anim-fade" key={state.hints}>
          <span className="hint-badge">подсказка {state.hints}</span>
          <span className="hint-text">{state.hintText[state.hintText.length - 1]}</span>
          <span className="hint-cost">−1 балл</span>
        </div>
      )}

      <div className="dossier">
        <div className="portrait-col">
          <div className="portrait">
            <img src={reveal && c.portraitReveal ? c.portraitReveal : c.portrait} alt="" />
            <div className="portrait-shade" />
            <div className="portrait-frame" />
          </div>
          <div className="portrait-tick t1" /><div className="portrait-tick t2" />
          <div className="portrait-tick t3" /><div className="portrait-tick t4" />
          {photoErr && (
            <div
              className="pen-circle photo"
              style={{
                left: `${(photoErr.x - photoErr.r) * 100}%`,
                top: `${(photoErr.y - photoErr.r * 0.15) * 100}%`,
                width: `${photoErr.r * 200}%`,
                height: `${photoErr.r * 30}%`,
              }}
            />
          )}
          <div className="portrait-cap eyebrow">
            {photoErr?.caption ? photoErr.caption : reveal && c.portraitRevealCredit ? c.portraitRevealCredit : c.portraitCredit}
          </div>
        </div>

        <div className="dossier-body">
          <h1 className="p-name">{c.person.name}</h1>
          <div className="p-first">
            {c.person.first}
            {c.person.years ? ` · ${c.person.years}` : ''}
          </div>
          <div className="p-role">{c.role}</div>
          <div className="hairline p-rule" />

          <div className="field-list">
            {fields.map((f, i) => (
              <div className={`field ${reveal && f.error ? 'is-error' : ''}`} key={i}>
                <div className="field-label eyebrow">{f.label}</div>
                <div className="field-value">
                  {reveal && f.error ? (
                    <>
                      {splitError(f.value, f.error).map((part, k) =>
                        part.hit ? (
                          <span className="wrong" key={k}>{part.text}</span>
                        ) : (
                          <span key={k}>{part.text}</span>
                        ),
                      )}
                      <span className="correct-line">
                        <span className="pen-label">верно</span>
                        {f.correct}
                      </span>
                    </>
                  ) : (
                    f.value
                  )}
                </div>
              </div>
            ))}
          </div>

          {!reveal && (
            <div className="card-instruction eyebrow">в деле одна ошибка · найдите и исправьте</div>
          )}

          {reveal && (
            <div className="verdict anim-rise">
              <div className="verdict-text">{c.reveal}</div>
              <div className="verdict-source eyebrow">{c.source}</div>
            </div>
          )}
        </div>
      </div>

      {reveal && <div className="stamp">Исправленному верить</div>}

      <footer className="dossier-foot">
        <div className="turn-chip">
          <span className="dot" style={{ background: state.turn.color }} />
          <span className="eyebrow">ход</span>
          <b>{state.turn.name}</b>
        </div>
        <div className="hint-dots">
          <span className="eyebrow">подсказки</span>
          {Array.from({ length: state.maxHints }).map((_, i) => (
            <i key={i} className={i < state.hints ? 'used' : ''} />
          ))}
        </div>
        <div className="diff-stars">
          <span className="eyebrow">сложность</span>
          {Array.from({ length: 3 }).map((_, i) => (
            <i key={i} className={i < c.difficulty ? 'on' : ''}>★</i>
          ))}
        </div>
      </footer>
    </div>
  )
}

/* ─────────────────── 9. ИТОГИ ─────────────────── */

function Results({ state }: { state: GameState }) {
  const max = Math.max(1, ...state.teams.map((t) => t.score))
  const sorted = [...state.teams].sort((a, b) => b.score - a.score)
  return (
    <div className="scene results">
      <Starfield density={160} />
      <header className="scene-head">
        <div>
          <div className="eyebrow gold">этап {state.stage.number} · завершён</div>
          <h2 className="scene-title">Итоги</h2>
        </div>
        <div className="eyebrow">восхождение продолжается</div>
      </header>
      <div className="board">
        {sorted.map((t, i) => (
          <div className="board-row anim-rise" key={t.id} style={{ animationDelay: `${0.1 + i * 0.12}s` }}>
            <div className={`board-rank numeral ${i === 0 ? 'first' : ''}`}>{String(i + 1).padStart(2, '0')}</div>
            <div className="board-name">{t.name}</div>
            <div className="board-bar">
              <div className="board-bar-fill" style={{ width: `${(t.score / max) * 100}%`, background: `linear-gradient(90deg, ${t.color}22, ${t.color})` }} />
            </div>
            <div className="board-score numeral" style={{ color: i === 0 ? 'var(--gold)' : undefined }}>{t.score}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Stop() {
  return (
    <div className="scene stop">
      <Starfield density={160} />
      <div className="stop-center">
        <div className="stop-inf">∞</div>
        <div className="eyebrow gold">этап завершён</div>
        <h1 className="display stop-title">До встречи<br />на орбите</h1>
      </div>
    </div>
  )
}

function AssistantView({ a }: { a: { status: string; question?: string; answer?: string; audio?: { file: string; dur: number } | null } }) {
  return (
    <div className="assistant-view">
      <div className="av-head">
        <span className="eyebrow gold">орион · на связи</span>
        {a.question ? <div className="av-question">{a.question}</div> : null}
      </div>
      <div className="av-holo">
        <Holo mode={a.status === 'speaking' ? 'speaking' : a.status === 'listening' ? 'listening' : 'thinking'} height={520} />
      </div>
      <div className="av-answer">
        {a.status === 'listening' && <span className="av-status">слушаю…</span>}
        {a.status === 'thinking' && <span className="av-status">думаю…</span>}
        {a.status === 'speaking' && a.answer ? <span className="av-text">{a.answer}</span> : null}
        {a.status === 'error' && <span className="av-status">связь потеряна</span>}
      </div>
      {a.audio?.file ? <audio key={a.audio.file} src={a.audio.file} autoPlay /> : null}
    </div>
  )
}

function splitError(value: string, error?: string) {
  if (!error) return [{ text: value, hit: false }]
  const i = value.indexOf(error)
  if (i < 0) return [{ text: value, hit: false }]
  return [
    { text: value.slice(0, i), hit: false },
    { text: error, hit: true },
    { text: value.slice(i + error.length), hit: false },
  ]
}
