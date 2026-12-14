import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { appendEvent, db, deleteMatch, matchEvents, undoLast, type Player } from '../db'
import { replay, suggestedPuller, type MatchEvent } from '../engine'
import { go } from '../router'
import { PlayerGrid, Screen, playerLabel } from '../ui'

type Mode = null | 'point' | 'drop' | 'callahan' | 'puller'

export default function LiveMatch({ id }: { id: string }) {
  const { t } = useTranslation()
  const match = useLiveQuery(() => db.matches.get(id), [id])
  const tn = useLiveQuery(() => (match ? db.tournaments.get(match.tournamentId) : undefined), [match?.tournamentId])
  const players = useLiveQuery(() => db.players.toArray(), [])
  const events = useLiveQuery(() => matchEvents(id), [id])
  const [mode, setMode] = useState<Mode>(null)
  const [puller, setPuller] = useState<string | null>(null)
  const [editingLine, setEditingLine] = useState(false)
  const [menu, setMenu] = useState(false)

  const state = useMemo(() => (events ? replay(events) : null), [events])
  const byId = useMemo(() => new Map((players ?? []).map((p) => [p.id, p])), [players])

  // Reset transient choices whenever the phase changes (including after undo).
  useEffect(() => {
    setMode(null)
    setPuller(null)
  }, [events?.length])

  if (!match || !tn || !state || !players) return null

  const add = (e: MatchEvent) => appendEvent(id, e)
  const name = (pid?: string | null) => playerLabel(pid ? byId.get(pid) : undefined)
  const roster = tn.roster.map((pid) => byId.get(pid)).filter(Boolean) as Player[]
  const line = state.line.map((pid) => byId.get(pid)).filter(Boolean) as Player[]
  const lastPoint = state.points.at(-1)

  let body
  if (state.phase === 'line' || editingLine) {
    body = (
      <LinePicker
        roster={roster}
        size={tn.playersPerLine}
        initial={editingLine ? state.line : []}
        previous={editingLine ? false : state.line}
        confirmLabel={editingLine ? t('live.updateLine') : t('live.startPoint', { n: state.points.length + 1 })}
        onCancel={editingLine ? () => setEditingLine(false) : undefined}
        onConfirm={async (ids) => {
          await add({ t: 'line', players: ids })
          setEditingLine(false)
        }}
      />
    )
  } else if (state.phase === 'pull') {
    const suggested = suggestedPuller(state)
    body =
      mode === 'puller' || puller ? (
        <>
          <h2>{puller ? t('live.pullResult', { name: name(puller) }) : t('live.whoPulls')}</h2>
          {!puller ? (
            <PlayerGrid players={line} onTap={setPuller} />
          ) : (
            <div className="big-row">
              <button className="btn big good" onClick={() => add({ t: 'pull', by: 'us', puller, brick: false })}>
                {t('live.goodPull')}
              </button>
              <button className="btn big warn" onClick={() => add({ t: 'pull', by: 'us', puller, brick: true })}>
                {t('live.brick')}
              </button>
            </div>
          )}
          <button
            className="btn block ghost"
            onClick={() => {
              setPuller(null)
              setMode(null)
            }}
          >
            {t('common.cancel')}
          </button>
        </>
      ) : (
        <>
          <h2>{t('live.whoPullsTeam')}</h2>
          <div className="big-row">
            <button className={'btn big' + (suggested === 'us' ? ' primary' : '')} onClick={() => setMode('puller')}>
              {t('live.wePull')}
            </button>
          </div>
          <p className="muted">{t('live.theyPull', { team: match.opponent })}</p>
          <div className="big-row">
            <button className={'btn big' + (suggested === 'them' ? ' primary' : '')} onClick={() => add({ t: 'pull', by: 'them', brick: false })}>
              {t('live.goodPull')}
            </button>
            <button className="btn big warn" onClick={() => add({ t: 'pull', by: 'them', brick: true })}>
              {t('live.brick')}
            </button>
          </div>
        </>
      )
  } else if (state.phase === 'pickup') {
    body = (
      <>
        <h2>{t('live.whoPicksUp')}</h2>
        <PlayerGrid players={line} onTap={(pid) => add({ t: 'pickup', player: pid })} />
      </>
    )
  } else if (state.phase === 'offense') {
    const thrower = state.thrower!
    body = (
      <>
        <div className="disc">
          <span className="muted">{t('live.discWith')}</span> <strong>{name(thrower)}</strong>
        </div>
        <h2>{mode === 'point' ? t('live.whoScored') : mode === 'drop' ? t('live.whoDropped') : t('live.passTo')}</h2>
        <PlayerGrid
          players={line}
          disabled={[thrower]}
          selected={[]}
          onTap={(pid) =>
            add({ t: 'pass', thrower, receiver: pid, result: mode === 'point' ? 'point' : mode === 'drop' ? 'drop' : 'completed' })
          }
        />
        {mode ? (
          <button className="btn block ghost" onClick={() => setMode(null)}>
            {t('common.cancel')}
          </button>
        ) : (
          <div className="actions">
            <button className="btn big good" onClick={() => setMode('point')}>
              {t('pass.point')}
            </button>
            <button className="btn big warn" onClick={() => setMode('drop')}>
              {t('pass.drop')}
            </button>
            <button className="btn big warn" onClick={() => add({ t: 'pass', thrower, result: 'throwaway' })}>
              {t('pass.throwaway')}
            </button>
            <button className="btn big warn" onClick={() => add({ t: 'pass', thrower, result: 'defended' })}>
              {t('pass.defended')}
            </button>
          </div>
        )}
      </>
    )
  } else {
    body = (
      <>
        <div className="disc">
          <strong>{t('live.opponentHasDisc', { team: match.opponent })}</strong>
        </div>
        {!mode && (
          <button className="btn block big" onClick={() => add({ t: 'oppPass' })}>
            {t('live.theirPass', { count: theirPasses(events ?? []) })}
          </button>
        )}
        <h2>{mode === 'callahan' ? t('live.whoCallahan') : t('live.whoD')}</h2>
        <PlayerGrid
          players={line}
          onTap={(pid) => add({ t: 'opp', result: mode === 'callahan' ? 'callahan' : 'd', player: pid })}
        />
        {mode ? (
          <button className="btn block ghost" onClick={() => setMode(null)}>
            {t('common.cancel')}
          </button>
        ) : (
          <div className="actions">
            <button className="btn big good" onClick={() => add({ t: 'opp', result: 'throwaway' })}>
              {t('opp.throwaway')}
            </button>
            <button className="btn big good" onClick={() => add({ t: 'opp', result: 'drop' })}>
              {t('opp.drop')}
            </button>
            <button className="btn big bad" onClick={() => add({ t: 'opp', result: 'point' })}>
              {t('opp.point')}
            </button>
            <button className="btn big" onClick={() => setMode('callahan')}>
              {t('opp.callahan')}
            </button>
          </div>
        )}
      </>
    )
  }

  return (
    <Screen
      title={`${t('match.vs')} ${match.opponent}`}
      back={`#/t/${tn.id}`}
      actions={
        <button className="btn small" onClick={() => setMenu(!menu)} aria-expanded={menu}>
          ⋯
        </button>
      }
    >
      <div className="scoreboard">
        <div>
          <span className="team">{tn.teamName}</span>
          <span className="score">{state.scoreUs}</span>
        </div>
        <span className="dash">–</span>
        <div>
          <span className="score">{state.scoreThem}</span>
          <span className="team">{match.opponent}</span>
        </div>
      </div>
      <div className="status muted">
        {state.points.length > 0 && t('live.pointN', { n: state.points.length })}
        {lastPoint?.startedOnOffense != null && state.phase !== 'line' && ` · ${lastPoint.startedOnOffense ? t('live.oPoint') : t('live.dPoint')}`}
        {state.halfDone && ` · ${t('live.secondHalf')}`}
      </div>

      {menu && (
        <div className="menu">
          {state.phase !== 'line' && (
            <button className="btn" onClick={() => (setEditingLine(true), setMenu(false))}>
              {t('live.changeLine')}
            </button>
          )}
          {state.phase === 'line' && !state.halfDone && (
            <button className="btn" onClick={() => (add({ t: 'half' }), setMenu(false))}>
              {t('live.halfTime')}
            </button>
          )}
          <a className="btn" href={`#/stats?t=${tn.id}&m=${id}`}>
            {t('live.matchStats')}
          </a>
          <button className="btn" onClick={() => (db.matches.update(id, { finished: !match.finished }), setMenu(false))}>
            {match.finished ? t('live.reopen') : t('live.finish')}
          </button>
          <button
            className="btn danger"
            onClick={async () => {
              if (window.confirm(t('live.confirmDelete'))) {
                await deleteMatch(id)
                go(`/t/${tn.id}`)
              }
            }}
          >
            {t('live.deleteMatch')}
          </button>
        </div>
      )}

      {match.finished ? <p className="note">{t('live.finishedNote')}</p> : body}

      <div className="undo-bar">
        <button className="btn" disabled={!events?.length} onClick={() => undoLast(id)}>
          ↶ {t('live.undo')}
        </button>
      </div>

      <EventLog events={events ?? []} name={name} />
    </Screen>
  )
}

function LinePicker({
  roster,
  size,
  initial,
  previous,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  roster: Player[]
  size: number
  initial: string[]
  previous?: string[] | false
  confirmLabel: string
  onConfirm: (ids: string[]) => void
  onCancel?: () => void
}) {
  const { t } = useTranslation()
  const [sel, setSel] = useState(initial)
  const toggle = (pid: string) => setSel((s) => (s.includes(pid) ? s.filter((x) => x !== pid) : s.length < size ? [...s, pid] : s))
  return (
    <>
      <h2>
        {t('live.pickLine')}{' '}
        <span className={sel.length === size ? 'ok' : 'muted'}>
          {sel.length}/{size}
        </span>
      </h2>
      <PlayerGrid players={roster} selected={sel} onTap={toggle} />
      <div className="row">
        {previous && previous.length > 0 && (
          <button className="btn grow" onClick={() => setSel(previous.filter((p) => roster.some((r) => r.id === p)))}>
            {t('live.sameLine')}
          </button>
        )}
        {sel.length > 0 && (
          <button className="btn grow" onClick={() => setSel([])}>
            {t('live.clear')}
          </button>
        )}
      </div>
      <button className="btn primary block big" disabled={sel.length === 0} onClick={() => onConfirm(sel)}>
        {confirmLabel}
        {sel.length > 0 && sel.length < size ? ` (${t('live.short', { n: size - sel.length })})` : ''}
      </button>
      {onCancel && (
        <button className="btn block ghost" onClick={onCancel}>
          {t('common.cancel')}
        </button>
      )}
    </>
  )
}

/** Opponent passes logged since they got the disc. */
function theirPasses(events: MatchEvent[]) {
  let n = 0
  for (let i = events.length - 1; i >= 0 && (events[i].t === 'oppPass' || events[i].t === 'line'); i--) if (events[i].t === 'oppPass') n++
  return n
}

function EventLog({ events, name }: { events: MatchEvent[]; name: (id?: string | null) => string }) {
  const { t } = useTranslation()
  const describe = (e: MatchEvent): string => {
    switch (e.t) {
      case 'line':
        return t('log.line', { names: e.players.map(name).join(', ') })
      case 'half':
        return t('log.half')
      case 'pull':
        return e.by === 'us'
          ? t(e.brick ? 'log.pullUsBrick' : 'log.pullUs', { name: name(e.puller) })
          : t(e.brick ? 'log.pullThemBrick' : 'log.pullThem')
      case 'pickup':
        return t('log.pickup', { name: name(e.player) })
      case 'pass':
        return t(`log.pass.${e.result}`, { from: name(e.thrower), to: name(e.receiver) })
      case 'opp':
        return t(`log.opp.${e.result}`, { name: name(e.player) })
      case 'oppPass':
        return t('log.oppPass')
    }
  }
  const recent = events.slice(-12).reverse()
  if (!recent.length) return null
  return (
    <details className="log" open>
      <summary>{t('live.log')}</summary>
      <ol>
        {recent.map((e, i) => (
          <li key={events.length - i}>{describe(e)}</li>
        ))}
      </ol>
    </details>
  )
}
