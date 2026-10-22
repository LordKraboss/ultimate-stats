import { apply, initialState, type MatchEvent } from './engine'

export interface PlayerStats {
  playerId: string
  pointsPlayed: number
  oPoints: number
  dPoints: number
  goals: number
  assists: number
  hockeyAssists: number
  throws: number
  completions: number
  /** Throws that were dropped by the receiver: not counted against the thrower. */
  throwsDropped: number
  catches: number
  throwaways: number
  defended: number
  drops: number
  ds: number
  callahans: number
  pulls: number
  bricks: number
  scoredOnField: number
  concededOnField: number
}

export interface TeamStats {
  label: string
  matches: number
  scoreUs: number
  scoreThem: number
  oPoints: number
  holds: number
  dPoints: number
  breaks: number
  possessions: number
  passes: number
  turnovers: number
  ds: number
  oppErrors: number
  pullsUs: number
  bricksUs: number
  pullsThem: number
  bricksThem: number
}

export const emptyPlayer = (playerId: string): PlayerStats => ({
  playerId,
  pointsPlayed: 0,
  oPoints: 0,
  dPoints: 0,
  goals: 0,
  assists: 0,
  hockeyAssists: 0,
  throws: 0,
  completions: 0,
  throwsDropped: 0,
  catches: 0,
  throwaways: 0,
  defended: 0,
  drops: 0,
  ds: 0,
  callahans: 0,
  pulls: 0,
  bricks: 0,
  scoredOnField: 0,
  concededOnField: 0,
})

export const emptyTeam = (label: string): TeamStats => ({
  label,
  matches: 0,
  scoreUs: 0,
  scoreThem: 0,
  oPoints: 0,
  holds: 0,
  dPoints: 0,
  breaks: 0,
  possessions: 0,
  passes: 0,
  turnovers: 0,
  ds: 0,
  oppErrors: 0,
  pullsUs: 0,
  bricksUs: 0,
  pullsThem: 0,
  bricksThem: 0,
})

export const completionPct = (p: PlayerStats) => {
  const attempts = p.throws - p.throwsDropped
  return attempts > 0 ? p.completions / attempts : null
}

export const plusMinus = (p: PlayerStats) => p.goals + p.assists + p.ds - p.throwaways - p.drops - p.defended

export const holdRate = (t: TeamStats) => (t.oPoints ? t.holds / t.oPoints : null)
export const breakRate = (t: TeamStats) => (t.dPoints ? t.breaks / t.dPoints : null)

/** Accumulates one match into the player map and returns the match's team stats. */
export function addMatch(
  events: MatchEvent[],
  players: Map<string, PlayerStats>,
  label: string,
): TeamStats {
  const team = emptyTeam(label)
  team.matches = 1
  const p = (id: string | undefined) => {
    if (!id) return null
    let s = players.get(id)
    if (!s) players.set(id, (s = emptyPlayer(id)))
    return s
  }

  const s = initialState()
  for (const e of events) {
    switch (e.t) {
      case 'pull':
        if (e.by === 'us') {
          team.pullsUs++
          if (e.brick) team.bricksUs++
          const puller = p(e.puller)
          if (puller) {
            puller.pulls++
            if (e.brick) puller.bricks++
          }
        } else {
          team.pullsThem++
          if (e.brick) team.bricksThem++
        }
        break
      case 'pickup':
        team.possessions++
        break
      case 'pass': {
        const thrower = p(e.thrower)!
        thrower.throws++
        if (e.result === 'completed' || e.result === 'point') {
          team.passes++
          thrower.completions++
          const r = p(e.receiver)
          if (r) r.catches++
          if (e.result === 'point') {
            thrower.assists++
            if (r) r.goals++
            const hockey = p(s.chain.at(-1))
            if (hockey) hockey.hockeyAssists++
          }
        } else {
          team.turnovers++
          if (e.result === 'drop') {
            thrower.throwsDropped++
            const r = p(e.receiver)
            if (r) r.drops++
          } else if (e.result === 'throwaway') thrower.throwaways++
          else thrower.defended++
        }
        break
      }
      case 'opp':
        if (e.result === 'd' || e.result === 'callahan') {
          team.ds++
          const d = p(e.player)
          if (d) {
            d.ds++
            if (e.result === 'callahan') {
              d.callahans++
              d.goals++
            }
          }
        } else if (e.result !== 'point') team.oppErrors++
        break
    }
    apply(s, e)
  }

  team.scoreUs = s.scoreUs
  team.scoreThem = s.scoreThem
  for (const pt of s.points) {
    if (pt.startedOnOffense === true) {
      team.oPoints++
      if (pt.scoredBy === 'us') team.holds++
    } else if (pt.startedOnOffense === false) {
      team.dPoints++
      if (pt.scoredBy === 'us') team.breaks++
    }
    for (const id of pt.players) {
      const ps = p(id)!
      ps.pointsPlayed++
      if (pt.startedOnOffense === true) ps.oPoints++
      if (pt.startedOnOffense === false) ps.dPoints++
      if (pt.scoredBy === 'us') ps.scoredOnField++
      if (pt.scoredBy === 'them') ps.concededOnField++
    }
  }
  return team
}

export function sumTeams(label: string, teams: TeamStats[]): TeamStats {
  const total = emptyTeam(label)
  for (const t of teams)
    for (const k of Object.keys(total) as (keyof TeamStats)[])
      if (k !== 'label') (total[k] as number) += t[k] as number
  return total
}

export interface StatsInput {
  matchId: string
  label: string
  events: MatchEvent[]
}

export function computeStats(matches: StatsInput[]) {
  const players = new Map<string, PlayerStats>()
  const perMatch = matches.map((m) => ({ matchId: m.matchId, ...addMatch(m.events, players, m.label) }))
  return { players, perMatch, total: sumTeams('Total', perMatch) }
}
