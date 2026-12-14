import { Fragment, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { analyzeGame, ratio, selectionReport, sumGames, type GameInput, type GameSummary, type PointInfo } from '../analysis'
import { pct } from '../ui'

const pct1 = (v: number | null) => (v == null ? '—' : `${(v * 100).toFixed(1)}%`)
const signed = (v: number, digits = 0) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(digits)
const tone = (v: number) => (v > 0 ? 'pos' : v < 0 ? 'neg' : '')
const xy = (x: number, y: number) => `${x}/${y}`

export default function Report({ games: inputs, nameOf }: { games: GameInput[]; nameOf: (id: string) => string }) {
  const { t } = useTranslation()
  const games = useMemo(() => inputs.map(analyzeGame), [inputs])
  const total = useMemo(() => sumGames(games), [games])
  const [sel, setSel] = useState<string[] | null>(null) // null = All
  const [open, setOpen] = useState<{ game: string; n: number } | null>(null)

  const selected = sel ?? games.map((g) => g.id)
  const selGames = games.filter((g) => selected.includes(g.id))
  const report = useMemo(
    () => selectionReport(inputs.filter((g) => selected.includes(g.id)), selGames),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inputs, games, selected.join(',')],
  )

  if (!games.length) return <p className="muted">{t('report.noGames')}</p>

  const toggle = (id: string) => {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]
    setSel(next.length === games.length ? null : next)
  }

  return (
    <div className="report">
      {/* 4.1 Summary tiles */}
      <section className="tiles">
        <div className="tile">
          <span className="tile-label">{t('report.score')}</span>
          <strong>
            {total.scoreUs}–{total.scoreThem}
          </strong>
        </div>
        <div className="tile">
          <span className="tile-label">{t('report.holdPct')}</span>
          <strong>{pct(ratio(total.holds, total.oPoints))}</strong>
          <span className="muted small">{t('report.xOfY', { x: total.holds, y: total.oPoints })}</span>
        </div>
        <div className="tile">
          <span className="tile-label">{t('report.breakPct')}</span>
          <strong>{pct(ratio(total.breaks, total.dPoints))}</strong>
          <span className="muted small">{t('report.xOfY', { x: total.breaks, y: total.dPoints })}</span>
        </div>
        <div className="tile">
          <span className="tile-label">{t('report.touchedBreaks')}</span>
          <strong>{xy(total.dTouchedWon, total.dTouched)}</strong>
          <span className="muted small">{pct(ratio(total.dTouchedWon, total.dTouched))}</span>
        </div>
      </section>

      {/* 4.2 Point by point */}
      <h2>{t('report.timeline')}</h2>
      <div className="timeline">
        {games.map((g) => (
          <div key={g.id} className="tl-game">
            <h3>
              {g.label} <span className="score-chip">{g.scoreUs}–{g.scoreThem}</span>
            </h3>
            <div className="tl-points">
              {g.points.map((p) => {
                const tip = t('report.pointTip', {
                  n: p.n,
                  side: p.offense === false ? t('report.defense') : p.offense === true ? t('report.offense') : '?',
                  result: p.won ? t('report.won') : p.lost ? t('report.lost') : t('report.unfinished'),
                  us: p.scoreUs,
                  them: p.scoreThem,
                  count: p.passes,
                })
                + (p.oppPasses ? t('report.theirTip', { count: p.oppPasses }) : '')
                const isOpen = open?.game === g.id && open.n === p.n
                return (
                  <button
                    key={p.n}
                    className={'tl-pt tip' + (p.won ? ' won' : '') + (isOpen ? ' open' : '')}
                    data-tip={tip}
                    aria-label={tip}
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? null : { game: g.id, n: p.n })}
                  >
                    {p.offense === false ? 'D' : p.offense === true ? 'O' : '?'}
                  </button>
                )
              })}
            </div>
            {open?.game === g.id && (() => {
              const p = g.points.find((x) => x.n === open.n)
              return p ? <PointDetail p={p} nameOf={nameOf} /> : null
            })()}
          </div>
        ))}
        <p className="muted small">{t('report.timelineLegend')}</p>
      </div>

      {/* 4.3 Per game */}
      <h2>{t('report.perGame')}</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th className="sticky">{t('report.col.opponent')}</th>
              {['score', 'holds', 'holdPct', 'breaks', 'breakPct', 'sofp', 'completion', 'passesPerPoint', 'oppPassesPerPoint', 'turnovers', 'throwaways', 'defended', 'drops', 'punished', 'ds', 'oppErrors'].map((k) => (
                <th key={k}>{t(`report.col.${k}`)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...games, total].map((g) => (
              <GameRow key={g.id} g={g} total={g === total} label={g === total ? t('stats.total') : g.label} />
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">{t('report.perGameNote')}</p>

      {/* 5. Game selector */}
      <div className="game-selector">
        <span className="small muted">{t('report.selectorLabel')}</span>
        <div className="chips">
          <button className={sel == null ? 'on' : ''} aria-pressed={sel == null} onClick={() => setSel(null)}>
            {t('stats.all')}
          </button>
          {games.map((g) => (
            <button key={g.id} className={sel != null && selected.includes(g.id) ? 'on' : ''} aria-pressed={sel != null && selected.includes(g.id)} onClick={() => toggle(g.id)}>
              {g.label}
            </button>
          ))}
        </div>
      </div>

      {!selGames.length ? (
        <p className="muted">{t('report.selectOne')}</p>
      ) : (
        <SelectionSections report={report} games={selGames} nameOf={nameOf} />
      )}

      {/* 7. Definitions */}
      <details className="defs">
        <summary>{t('report.defsTitle')}</summary>
        <ul>
          {(t('report.defs', { returnObjects: true }) as string[]).map((d, i) => (
            <li key={i}>{d}</li>
          ))}
        </ul>
      </details>
    </div>
  )
}

/** What happened in one point: our passes chained by possession, and the opponent's possessions. */
function PointDetail({ p, nameOf }: { p: PointInfo; nameOf: (id: string) => string }) {
  const { t } = useTranslation()
  const lines: string[] = []
  let cur: string[] = []
  let opp = 0
  const flush = (end?: string) => {
    if (cur.length || end) lines.push(cur.join(' → ') + (end ?? ''))
    cur = []
  }
  for (const e of p.events) {
    if (e.t === 'pull') lines.push(e.by === 'us' ? t('report.detail.pullUs', { name: e.puller ? nameOf(e.puller) : '?' }) + (e.brick ? ` (${t('live.brick')})` : '') : t('report.detail.pullThem') + (e.brick ? ` (${t('live.brick')})` : ''))
    else if (e.t === 'pickup') cur = [nameOf(e.player)]
    else if (e.t === 'pass') {
      if (!cur.length) cur = [nameOf(e.thrower)]
      if (e.result === 'completed' && e.receiver) cur.push(nameOf(e.receiver))
      else if (e.result === 'point') {
        cur.push(nameOf(e.receiver ?? '?'))
        flush(`: ${t('report.detail.goal')}`)
      } else if (e.result === 'drop') {
        cur.push(nameOf(e.receiver ?? '?'))
        flush(`: ${t('pass.drop').toLowerCase()}`)
      } else flush(`: ${t(`pass.${e.result}`).toLowerCase()}`)
    } else if (e.t === 'oppPass') opp++
    else if (e.t === 'opp') {
      lines.push((opp ? t('report.detail.theirPasses', { count: opp }) + ' → ' : '') + t(`log.opp.${e.result}`, { name: e.player ? nameOf(e.player) : '?' }))
      opp = 0
    }
  }
  flush()
  return (
    <div className="tl-detail">
      <strong>
        {t('report.detail.title', {
          n: p.n,
          side: p.offense === false ? t('report.defense') : p.offense === true ? t('report.offense') : '?',
          result: p.won ? t('report.won') : p.lost ? t('report.lost') : t('report.unfinished'),
          us: p.scoreUs,
          them: p.scoreThem,
        })}
      </strong>
      <span className="muted">{t('report.detail.passes', { count: p.passes, possessions: p.possessions })}</span>
      {p.oppPasses > 0 && <span className="muted">{t('report.detail.theirTotal', { count: p.oppPasses })}</span>}
      <ol>
        {lines.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ol>
    </div>
  )
}

function GameRow({ g, total, label }: { g: GameSummary; total: boolean; label: string }) {
  return (
    <tr className={total ? 'total' : ''}>
      <th className="sticky">{label}</th>
      <td>
        {g.scoreUs}–{g.scoreThem}
      </td>
      <td>{xy(g.holds, g.oPoints)}</td>
      <td>{pct(ratio(g.holds, g.oPoints))}</td>
      <td>{xy(g.breaks, g.dPoints)}</td>
      <td>{pct(ratio(g.breaks, g.dPoints))}</td>
      <td>{xy(g.scoredFirstPossession, g.dPoints)}</td>
      <td>{pct1(ratio(g.completions, g.passes))}</td>
      <td>{g.points.length ? (g.passes / g.points.length).toFixed(1) : '—'}</td>
      <td>{g.oppPassPoints ? (g.oppPasses / g.oppPassPoints).toFixed(1) : '—'}</td>
      <td>{g.turnovers}</td>
      <td>{g.throwaways}</td>
      <td>{g.defended}</td>
      <td>{g.drops}</td>
      <td>{xy(g.punished, g.turnovers)}</td>
      <td>{g.ds}</td>
      <td>{g.oppErrors}</td>
    </tr>
  )
}

function SelectionSections({
  report,
  games,
  nameOf,
}: {
  report: ReturnType<typeof selectionReport>
  games: GameSummary[]
  nameOf: (id: string) => string
}) {
  const { t } = useTranslation()
  const creators = [...report.players]
    .map((p) => ({ id: p.playerId, plus: p.goals + p.assists, minus: p.throwTurnovers + p.drops, p }))
    .filter((r) => r.plus || r.minus || r.p.pointsPlayed)
    .sort((a, b) => b.plus - a.plus || a.minus - b.minus)
  const max = Math.max(1, ...creators.map((r) => Math.max(r.plus, r.minus)))

  return (
    <>
      {/* 6.1 Creates and loses */}
      <h2>{t('report.creates')}</h2>
      <div className="diverging" role="table">
        <div className="dv-head muted small" role="row">
          <span role="columnheader">{t('report.losesAxis')}</span>
          <span />
          <span role="columnheader">{t('report.createsAxis')}</span>
        </div>
        {creators.map((r) => {
          const tip = t('report.createsTip', {
            name: nameOf(r.id),
            goals: r.p.goals,
            assists: r.p.assists,
            throws: r.p.throwTurnovers,
            drops: r.p.drops,
          })
          return (
            <div key={r.id} className="dv-row tip" tabIndex={0} data-tip={tip} role="row" aria-label={tip}>
              <div className="dv-left">
                <span className="dv-val">{r.minus || ''}</span>
                <span className="dv-bar lose" style={{ width: `${(r.minus / max) * 100}%` }} />
              </div>
              <span className="dv-name">{nameOf(r.id)}</span>
              <div className="dv-right">
                <span className="dv-bar create" style={{ width: `${(r.plus / max) * 100}%` }} />
                <span className="dv-val">{r.plus || ''}</span>
              </div>
            </div>
          )
        })}
      </div>
      <p className="muted small">{t('report.createsNote')}</p>

      {/* 6.2 Players */}
      <h2>{t('report.playerTable')}</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th className="sticky">{t('stats.player')}</th>
              {['pointsPlayed', 'plusMinus', 'expected', 'diff', 'holds', 'breaks', 'goals', 'assists', 'hockeyAssists', 'throws', 'completion', 'throwTurnovers', 'drops', 'ds', 'pulls', 'bricks'].map((k) => (
                <th key={k}>{t(`report.col.${k}`)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.players.map((p) => (
              <tr key={p.playerId}>
                <th className="sticky">{nameOf(p.playerId)}</th>
                <td>{p.pointsPlayed}</td>
                <td className={tone(p.plusMinus)}>{signed(p.plusMinus)}</td>
                <td>{signed(p.expected, 1)}</td>
                <td className={tone(p.diff)}>{signed(p.diff, 1)}</td>
                <td>{xy(p.holds, p.oPoints)}</td>
                <td>{xy(p.breaks, p.dPoints)}</td>
                <td>{p.goals}</td>
                <td>{p.assists}</td>
                <td>{p.hockeyAssists}</td>
                <td>{p.throws}</td>
                <td>{pct1(ratio(p.completions, p.throws))}</td>
                <td>{p.throwTurnovers}</td>
                <td>{p.drops}</td>
                <td>{p.ds}</td>
                <td>{p.pulls}</td>
                <td>{p.bricks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">{t('report.playerNote')}</p>

      {/* 6.3 Pairs */}
      <h2>{t('report.pairs')}</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th className="sticky" rowSpan={2}>
                {t('report.col.pair')}
              </th>
              <th colSpan={4} className="group">
                {t('report.selectedGames')}
              </th>
              {games.map((g) => (
                <th key={g.id} colSpan={2} className="group">
                  {g.label}
                </th>
              ))}
            </tr>
            <tr>
              <th>{t('report.col.together')}</th>
              <th>{t('report.col.plusMinus')}</th>
              <th>{t('report.col.holds')}</th>
              <th>{t('report.col.breaks')}</th>
              {games.map((g) => (
                <Fragment key={g.id}>
                  <th className="group-start">{t('report.col.points')}</th>
                  <th>{t('report.col.plusMinus')}</th>
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.pairs.map((pr) => (
              <tr key={pr.a + pr.b}>
                <th className="sticky">
                  {nameOf(pr.a)} + {nameOf(pr.b)}
                </th>
                <td>{pr.points}</td>
                <td className={tone(pr.plusMinus)}>{signed(pr.plusMinus)}</td>
                <td>{xy(pr.holds, pr.oPoints)}</td>
                <td>{xy(pr.breaks, pr.dPoints)}</td>
                {games.map((g) => {
                  const pg = pr.perGame.get(g.id)
                  return (
                    <Fragment key={g.id}>
                      <td className="group-start">{pg ? pg.points : '—'}</td>
                      <td className={pg ? tone(pg.plusMinus) : ''}>{pg ? signed(pg.plusMinus) : '—'}</td>
                    </Fragment>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">{t('report.pairsNote')}</p>

      {/* 6.4 Connections */}
      <h2>{t('report.connections')}</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th className="sticky">{t('report.col.connection')}</th>
              <th>{t('report.col.passes')}</th>
              <th>{t('report.col.connGoals')}</th>
            </tr>
          </thead>
          <tbody>
            {report.connections.map((c) => (
              <tr key={c.thrower + c.receiver}>
                <th className="sticky">
                  {nameOf(c.thrower)} → {nameOf(c.receiver)}
                </th>
                <td>{c.passes}</td>
                <td>{c.goals}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
