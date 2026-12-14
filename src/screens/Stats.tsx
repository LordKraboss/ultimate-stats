import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { db, matchEvents, type Match, type Player } from '../db'
import type { MatchEvent } from '../engine'
import { saveFile, slug, toCsv } from '../export'
import { exportMatches } from '../transfer'
import { breakRate, completionPct, computeStats, holdRate, plusMinus, type PlayerStats, type TeamStats } from '../stats'
import { Screen, pct, playerLabel } from '../ui'
import Report from './Report'

type Col = { key: string; get: (p: PlayerStats) => number | null; fmt?: (v: number | null) => string }

const PLAYER_COLS: Col[] = [
  { key: 'pointsPlayed', get: (p) => p.pointsPlayed },
  { key: 'oPoints', get: (p) => p.oPoints },
  { key: 'dPoints', get: (p) => p.dPoints },
  { key: 'goals', get: (p) => p.goals },
  { key: 'assists', get: (p) => p.assists },
  { key: 'hockeyAssists', get: (p) => p.hockeyAssists },
  { key: 'ds', get: (p) => p.ds },
  { key: 'throws', get: (p) => p.throws },
  { key: 'completions', get: (p) => p.completions },
  { key: 'completionPct', get: completionPct, fmt: pct },
  { key: 'catches', get: (p) => p.catches },
  { key: 'throwaways', get: (p) => p.throwaways },
  { key: 'defended', get: (p) => p.defended },
  { key: 'drops', get: (p) => p.drops },
  { key: 'callahans', get: (p) => p.callahans },
  { key: 'pulls', get: (p) => p.pulls },
  { key: 'bricks', get: (p) => p.bricks },
  { key: 'plusMinus', get: plusMinus },
  { key: 'onField', get: (p) => p.scoredOnField - p.concededOnField },
]

type TCol = { key: string; get: (t: TeamStats) => number | string | null; fmt?: (v: number | null) => string }

const TEAM_COLS: TCol[] = [
  { key: 'score', get: (t) => `${t.scoreUs}–${t.scoreThem}` },
  { key: 'oPoints', get: (t) => t.oPoints },
  { key: 'holds', get: (t) => t.holds },
  { key: 'holdRate', get: holdRate, fmt: pct },
  { key: 'dPoints', get: (t) => t.dPoints },
  { key: 'breaks', get: (t) => t.breaks },
  { key: 'breakRate', get: breakRate, fmt: pct },
  { key: 'possessions', get: (t) => t.possessions },
  { key: 'passes', get: (t) => t.passes },
  { key: 'turnovers', get: (t) => t.turnovers },
  { key: 'ds', get: (t) => t.ds },
  { key: 'oppErrors', get: (t) => t.oppErrors },
  { key: 'pullsUs', get: (t) => t.pullsUs },
  { key: 'bricksUs', get: (t) => t.bricksUs },
  { key: 'pullsThem', get: (t) => t.pullsThem },
  { key: 'bricksThem', get: (t) => t.bricksThem },
]

const csvVal = (v: number | string | null, fmt?: (v: number | null) => string) =>
  v == null ? '' : fmt && typeof v === 'number' ? Math.round(v * 1000) / 10 : v

export default function Stats({ query }: { query: URLSearchParams }) {
  const { t } = useTranslation()
  const tournaments = useLiveQuery(() => db.tournaments.orderBy('createdAt').reverse().toArray(), [])
  const players = useLiveQuery(() => db.players.toArray(), [])
  const [selT, setSelT] = useState<string[] | null>(query.get('t')?.split(',') ?? null)
  const [selM, setSelM] = useState<string[] | null>(query.get('m')?.split(',') ?? null)
  const [tab, setTab] = useState<'report' | 'players' | 'team'>('report')
  const [sort, setSort] = useState('pointsPlayed')

  const activeT = selT ?? tournaments?.map((x) => x.id) ?? []
  const matches = useLiveQuery(
    () => db.matches.where('tournamentId').anyOf(activeT).sortBy('createdAt'),
    [activeT.join(',')],
  )
  const activeM = (matches ?? []).filter((m) => !selM || selM.includes(m.id))
  const data = useLiveQuery(
    async () => Promise.all(activeM.map(async (m) => ({ match: m, events: await matchEvents(m.id) }))),
    [activeM.map((m) => m.id).join(',')],
  )

  const byId = useMemo(() => new Map((players ?? []).map((p) => [p.id, p])), [players])
  const tName = useMemo(() => new Map((tournaments ?? []).map((x) => [x.id, x.name])), [tournaments])
  const multiT = activeT.length > 1
  const label = (m: Match) => `${t('match.vs')} ${m.opponent}${multiT ? ` (${tName.get(m.tournamentId)})` : ''}`

  const stats = useMemo(
    () => (data ? computeStats(data.map((d) => ({ matchId: d.match.id, label: label(d.match), events: d.events }))) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, multiT, tName],
  )

  const reportGames = useMemo(
    () => data?.map((d) => ({ id: d.match.id, label: `${d.match.opponent}${multiT ? ` (${tName.get(d.match.tournamentId)})` : ''}`, events: d.events })),
    [data, multiT, tName],
  )

  if (!tournaments || !players) return null

  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])
  const sortCol = PLAYER_COLS.find((c) => c.key === sort) ?? PLAYER_COLS[0]
  const rows = stats
    ? [...stats.players.values()]
        .filter((p) => p.pointsPlayed > 0 || p.throws > 0 || p.ds > 0 || p.pulls > 0)
        .sort((a, b) => (sortCol.get(b) ?? -1) - (sortCol.get(a) ?? -1))
    : []
  const nameOf = (id: string) => playerLabel(byId.get(id) as Player | undefined)
  const scopeName = slug(
    activeM.length === 1 ? `${tName.get(activeM[0].tournamentId)}-vs-${activeM[0].opponent}` : activeT.map((x) => tName.get(x) ?? '').join('-'),
  )

  const exportPlayers = () =>
    saveFile(
      `${scopeName}-players.csv`,
      toCsv([
        [t('stats.player'), ...PLAYER_COLS.map((c) => t(`stats.col.${c.key}`))],
        ...rows.map((p) => [byId.get(p.playerId)?.name ?? '', ...PLAYER_COLS.map((c) => csvVal(c.get(p), c.fmt))]),
      ]),
      'text/csv;charset=utf-8',
    )

  const exportTeam = () =>
    stats &&
    saveFile(
      `${scopeName}-team.csv`,
      toCsv([
        [t('stats.match'), ...TEAM_COLS.map((c) => t(`stats.col.${c.key}`))],
        ...[...stats.perMatch, stats.total].map((r) => [r === stats.total ? t('stats.total') : r.label, ...TEAM_COLS.map((c) => csvVal(c.get(r), c.fmt))]),
      ]),
      'text/csv;charset=utf-8',
    )

  const exportEvents = () =>
    data &&
    saveFile(
      `${scopeName}-events.csv`,
      toCsv([
        ['tournament', 'opponent', 'date', 'seq', 'point', 'type', 'result', 'team', 'player', 'receiver', 'brick', 'line'],
        ...data.flatMap(({ match, events }) => eventRows(match, events, (id) => byId.get(id ?? '')?.name ?? '', tName.get(match.tournamentId) ?? '')),
      ]),
      'text/csv;charset=utf-8',
    )

  const exportJson = async () =>
    saveFile(`${scopeName}.json`, JSON.stringify(await exportMatches(activeM.map((m) => m.id))), 'application/json')

  return (
    <Screen wide title={t('stats.title')} back={query.get('m') ? `#/m/${query.get('m')}` : query.get('t') ? `#/t/${query.get('t')}` : '#/'}>
      <div className="field">
        <span>{t('stats.tournaments')}</span>
        <div className="chips">
          {tournaments.map((x) => (
            <button
              key={x.id}
              className={activeT.includes(x.id) ? 'on' : ''}
              onClick={() => {
                setSelT(toggle(activeT, x.id))
                setSelM(null)
              }}
            >
              {x.name}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>
          {t('stats.matches')}{' '}
          <button className="linkish" onClick={() => setSelM(null)}>
            {t('stats.all')}
          </button>
        </span>
        <div className="chips">
          {(matches ?? []).map((m) => (
            <button
              key={m.id}
              className={!selM || selM.includes(m.id) ? 'on' : ''}
              onClick={() => setSelM(toggle(selM ?? (matches ?? []).map((x) => x.id), m.id))}
            >
              {label(m)}
            </button>
          ))}
        </div>
      </div>

      <div className="seg">
        <button className={tab === 'report' ? 'on' : ''} onClick={() => setTab('report')}>
          {t('stats.report')}
        </button>
        <button className={tab === 'players' ? 'on' : ''} onClick={() => setTab('players')}>
          {t('stats.players')}
        </button>
        <button className={tab === 'team' ? 'on' : ''} onClick={() => setTab('team')}>
          {t('stats.team')}
        </button>
      </div>

      {data && tab === 'report' && (
        <Report games={reportGames ?? []} nameOf={(id) => byId.get(id)?.name ?? '?'} />
      )}

      {stats && tab === 'players' && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className="sticky">{t('stats.player')}</th>
                {PLAYER_COLS.map((c) => (
                  <th key={c.key} className={sort === c.key ? 'sorted' : ''} onClick={() => setSort(c.key)} title={t(`stats.help.${c.key}`, { defaultValue: '' })}>
                    {t(`stats.col.${c.key}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.playerId}>
                  <th className="sticky">{nameOf(p.playerId)}</th>
                  {PLAYER_COLS.map((c) => {
                    const v = c.get(p)
                    return <td key={c.key}>{c.fmt ? c.fmt(v) : v}</td>
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {stats && tab === 'team' && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className="sticky">{t('stats.match')}</th>
                {TEAM_COLS.map((c) => (
                  <th key={c.key}>{t(`stats.col.${c.key}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...stats.perMatch, stats.total].map((r, i) => (
                <tr key={i} className={r === stats.total ? 'total' : ''}>
                  <th className="sticky">{r === stats.total ? t('stats.total') : r.label}</th>
                  {TEAM_COLS.map((c) => {
                    const v = c.get(r)
                    return <td key={c.key}>{c.fmt && typeof v !== 'string' ? c.fmt(v) : v}</td>
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab !== 'report' && <p className="muted small">{t('stats.legend')}</p>}

      <h2>{t('stats.export')}</h2>
      <div className="row wrap">
        <button className="btn grow" onClick={exportPlayers} disabled={!rows.length}>
          {t('stats.exportPlayers')}
        </button>
        <button className="btn grow" onClick={exportTeam} disabled={!stats?.perMatch.length}>
          {t('stats.exportTeam')}
        </button>
        <button className="btn grow" onClick={exportEvents} disabled={!data?.length}>
          {t('stats.exportEvents')}
        </button>
        <button className="btn grow" onClick={exportJson} disabled={!activeM.length}>
          {t('stats.exportJson')}
        </button>
      </div>
      <p className="muted small">{t('stats.exportJsonHelp')}</p>
    </Screen>
  )
}

function eventRows(match: Match, events: MatchEvent[], name: (id?: string) => string, tournament: string) {
  let point = 0
  let inPoint = false
  return events.map((e, i) => {
    if (e.t === 'line' && !inPoint) {
      point++
      inPoint = true
    }
    const base = [tournament, match.opponent, match.date, i + 1, point, e.t]
    let row: (string | number)[]
    switch (e.t) {
      case 'line':
        row = [...base, '', 'us', '', '', '', e.players.map(name).join(' / ')]
        break
      case 'half':
        row = [...base, '', '', '', '', '', '']
        break
      case 'pull':
        row = [...base, '', e.by, name(e.puller), '', e.brick ? 'yes' : 'no', '']
        break
      case 'pickup':
        row = [...base, '', 'us', name(e.player), '', '', '']
        break
      case 'pass':
        if (e.result === 'point') inPoint = false
        row = [...base, e.result, 'us', name(e.thrower), name(e.receiver), '', '']
        break
      case 'oppPass':
        row = [...base, 'completed', 'them', '', '', '', '']
        break
      case 'opp':
        if (e.result === 'point' || e.result === 'callahan') inPoint = false
        row = [...base, e.result, 'them', name(e.player), '', '', '']
        break
    }
    return row
  })
}
