// Match report: point-level analysis built from each game's event log.
// Every number here derives from `analyzeGame`, which turns a game's events
// into points (O/D, won/lost, running score...). See the "report" locale keys
// for the definitions shown to the user.

import { replay, type MatchEvent } from './engine'

export interface GameInput {
  id: string
  label: string
  events: MatchEvent[]
}

export interface PointInfo {
  n: number
  /** true = offense point (they pulled), false = defense point (we pulled), null = no pull logged. */
  offense: boolean | null
  won: boolean
  lost: boolean
  brick: boolean
  /** We picked up the disc at least once during the point. */
  touched: boolean
  /** D point they scored before we ever had the disc. */
  scoredFirstPossession: boolean
  scoreUs: number
  scoreThem: number
  players: string[]
  /** Our passes in the point (all results). */
  passes: number
  /** Our possessions in the point (pickups). */
  possessions: number
  /** Opponent passes logged in the point (only if tracked). */
  oppPasses: number
  /** The point's events, for the detail view. */
  events: MatchEvent[]
}

export interface GameSummary {
  id: string
  label: string
  points: PointInfo[]
  scoreUs: number
  scoreThem: number
  oPoints: number
  holds: number
  dPoints: number
  breaks: number
  dTouched: number
  dTouchedWon: number
  scoredFirstPossession: number
  passes: number
  completions: number
  turnovers: number
  throwaways: number
  defended: number
  drops: number
  punished: number
  ds: number
  oppErrors: number
  /** Opponent passes, and the points of the games where they were tracked. */
  oppPasses: number
  oppPassPoints: number
}

const isTurnover = (e: MatchEvent) =>
  e.t === 'pass' && (e.result === 'throwaway' || e.result === 'drop' || e.result === 'defended')

export function analyzeGame(g: GameInput): GameSummary {
  const s = replay(g.events)
  const out: GameSummary = {
    id: g.id,
    label: g.label,
    points: [],
    scoreUs: 0,
    scoreThem: 0,
    oPoints: 0,
    holds: 0,
    dPoints: 0,
    breaks: 0,
    dTouched: 0,
    dTouchedWon: 0,
    scoredFirstPossession: 0,
    passes: 0,
    completions: 0,
    turnovers: 0,
    throwaways: 0,
    defended: 0,
    drops: 0,
    punished: 0,
    ds: 0,
    oppErrors: 0,
    oppPasses: 0,
    oppPassPoints: 0,
  }
  for (const pt of s.points) {
    const won = pt.scoredBy === 'us'
    const lost = pt.scoredBy === 'them'
    if (won) out.scoreUs++
    if (lost) out.scoreThem++
    const offense = pt.startedOnOffense
    const evs = pt.events.filter((e) => e.t !== 'line' && e.t !== 'half')
    const pull = evs.find((e) => e.t === 'pull')
    const touched = evs.some((e) => e.t === 'pickup')
    const brick = offense === false && pull?.t === 'pull' && pull.brick
    const sofp = offense === false && lost && !touched

    if (offense === true) {
      out.oPoints++
      if (won) out.holds++
    } else if (offense === false) {
      out.dPoints++
      if (won) out.breaks++
      if (touched) {
        out.dTouched++
        if (won) out.dTouchedWon++
      }
      if (sofp) out.scoredFirstPossession++
    }

    evs.forEach((e, i) => {
      if (e.t === 'pass') {
        out.passes++
        if (e.result === 'completed' || e.result === 'point') out.completions++
        if (isTurnover(e)) {
          out.turnovers++
          if (e.result === 'throwaway') out.throwaways++
          else if (e.result === 'defended') out.defended++
          else out.drops++
          const next = evs.slice(i + 1).find((x) => x.t !== 'oppPass')
          if (next?.t === 'opp' && next.result === 'point') out.punished++
        }
      } else if (e.t === 'oppPass') out.oppPasses++
      else if (e.t === 'opp') {
        if (e.result === 'd' || e.result === 'callahan') out.ds++
        else if (e.result === 'throwaway' || e.result === 'drop') out.oppErrors++
      }
    })

    out.points.push({
      n: pt.index,
      offense,
      won,
      lost,
      brick: !!brick,
      touched,
      scoredFirstPossession: sofp,
      scoreUs: out.scoreUs,
      scoreThem: out.scoreThem,
      players: pt.players,
      passes: evs.filter((e) => e.t === 'pass').length,
      possessions: evs.filter((e) => e.t === 'pickup').length,
      oppPasses: evs.filter((e) => e.t === 'oppPass').length,
      events: evs,
    })
  }
  if (out.oppPasses) out.oppPassPoints = out.points.length
  return out
}

export function sumGames(games: GameSummary[]): GameSummary {
  const total = analyzeGame({ id: 'total', label: 'Total', events: [] })
  for (const g of games)
    for (const k of Object.keys(total) as (keyof GameSummary)[])
      if (typeof total[k] === 'number') (total[k] as number) += g[k] as number
  total.points = games.flatMap((g) => g.points)
  return total
}

export const ratio = (x: number, y: number) => (y ? x / y : null)

export interface PlayerReport {
  playerId: string
  pointsPlayed: number
  won: number
  lost: number
  oPoints: number
  holds: number
  dPoints: number
  breaks: number
  goals: number
  assists: number
  hockeyAssists: number
  throws: number
  completions: number
  throwTurnovers: number
  drops: number
  ds: number
  pulls: number
  bricks: number
  plusMinus: number
  expected: number
  diff: number
}

const emptyPlayer = (playerId: string): PlayerReport => ({
  playerId,
  pointsPlayed: 0,
  won: 0,
  lost: 0,
  oPoints: 0,
  holds: 0,
  dPoints: 0,
  breaks: 0,
  goals: 0,
  assists: 0,
  hockeyAssists: 0,
  throws: 0,
  completions: 0,
  throwTurnovers: 0,
  drops: 0,
  ds: 0,
  pulls: 0,
  bricks: 0,
  plusMinus: 0,
  expected: 0,
  diff: 0,
})

export interface PairReport {
  a: string
  b: string
  points: number
  plusMinus: number
  oPoints: number
  holds: number
  dPoints: number
  breaks: number
  /** Per game id; absent when they did not play together in that game. */
  perGame: Map<string, { points: number; plusMinus: number }>
}

export interface Connection {
  thrower: string
  receiver: string
  passes: number
  goals: number
}

const round1 = (v: number) => Math.round(v * 10) / 10

/** Player, pair and connection stats over the selected games. */
export function selectionReport(inputs: GameInput[], games: GameSummary[]) {
  const total = sumGames(games)
  const holdRate = ratio(total.holds, total.oPoints) ?? 0
  const breakRate = ratio(total.breaks, total.dPoints) ?? 0

  const players = new Map<string, PlayerReport>()
  const P = (id: string | undefined) => {
    if (!id) return null
    let p = players.get(id)
    if (!p) players.set(id, (p = emptyPlayer(id)))
    return p
  }
  const pairs = new Map<string, PairReport>()
  const conns = new Map<string, Connection>()

  for (const g of games) {
    for (const pt of g.points) {
      const delta = pt.won ? 1 : pt.lost ? -1 : 0
      for (const id of pt.players) {
        const p = P(id)!
        p.pointsPlayed++
        if (pt.won) p.won++
        if (pt.lost) p.lost++
        if (pt.offense === true) {
          p.oPoints++
          if (pt.won) p.holds++
        } else if (pt.offense === false) {
          p.dPoints++
          if (pt.won) p.breaks++
        }
      }
      const ids = [...new Set(pt.players)].sort()
      for (let i = 0; i < ids.length; i++)
        for (let j = i + 1; j < ids.length; j++) {
          const key = ids[i] + '|' + ids[j]
          let pr = pairs.get(key)
          if (!pr)
            pairs.set(
              key,
              (pr = { a: ids[i], b: ids[j], points: 0, plusMinus: 0, oPoints: 0, holds: 0, dPoints: 0, breaks: 0, perGame: new Map() }),
            )
          pr.points++
          pr.plusMinus += delta
          if (pt.offense === true) {
            pr.oPoints++
            if (pt.won) pr.holds++
          } else if (pt.offense === false) {
            pr.dPoints++
            if (pt.won) pr.breaks++
          }
          const pg = pr.perGame.get(g.id) ?? { points: 0, plusMinus: 0 }
          pg.points++
          pg.plusMinus += delta
          pr.perGame.set(g.id, pg)
        }
    }
  }

  for (const g of inputs) {
    // Throwers of the completed passes in the current possession, for hockey assists.
    let chain: string[] = []
    for (const e of g.events) {
      if (e.t === 'pickup' || e.t === 'opp' || e.t === 'pull') chain = []
      if (e.t === 'pull' && e.by === 'us') {
        const p = P(e.puller)
        if (p) {
          p.pulls++
          if (e.brick) p.bricks++
        }
      } else if (e.t === 'pass') {
        const thrower = P(e.thrower)!
        thrower.throws++
        if (e.result === 'completed' || e.result === 'point') {
          thrower.completions++
          if (e.receiver) {
            const key = e.thrower + '>' + e.receiver
            const c = conns.get(key) ?? { thrower: e.thrower, receiver: e.receiver, passes: 0, goals: 0 }
            c.passes++
            if (e.result === 'point') c.goals++
            conns.set(key, c)
          }
          if (e.result === 'point') {
            thrower.assists++
            const r = P(e.receiver)
            if (r) r.goals++
            const h = P(chain.at(-1))
            if (h) h.hockeyAssists++
            chain = []
          } else chain.push(e.thrower)
        } else {
          chain = []
          if (e.result === 'drop') {
            const r = P(e.receiver)
            if (r) r.drops++
          } else thrower.throwTurnovers++
        }
      } else if (e.t === 'opp' && (e.result === 'd' || e.result === 'callahan')) {
        const p = P(e.player)
        if (p) {
          p.ds++
          if (e.result === 'callahan') p.goals++
        }
      }
    }
  }

  for (const p of players.values()) {
    p.plusMinus = p.won - p.lost
    p.expected = round1(2 * (p.oPoints * holdRate + p.dPoints * breakRate) - p.pointsPlayed)
    p.diff = round1(p.plusMinus - p.expected)
  }

  return {
    total,
    holdRate,
    breakRate,
    players: [...players.values()].sort((a, b) => b.pointsPlayed - a.pointsPlayed),
    pairs: [...pairs.values()].sort((a, b) => b.plusMinus - a.plusMinus || b.points - a.points),
    connections: [...conns.values()].sort((a, b) => b.passes - a.passes || b.goals - a.goals).slice(0, 10),
  }
}
