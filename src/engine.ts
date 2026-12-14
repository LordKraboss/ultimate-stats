// A match is an ordered list of events. Everything else (score, whose disc it is,
// stats) is computed by replaying them, so undo is just dropping the last event.

export type PassResult = 'completed' | 'point' | 'drop' | 'throwaway' | 'defended'
export type OppResult = 'throwaway' | 'drop' | 'd' | 'point' | 'callahan'

export type MatchEvent =
  /** Picks the line: at the start of a point, or a substitution during one. */
  | { t: 'line'; players: string[] }
  | { t: 'pull'; by: 'us' | 'them'; puller?: string; brick: boolean }
  /** Who takes the disc first, at the start of a possession. */
  | { t: 'pickup'; player: string }
  /** receiver = catcher for completed/point, the player who dropped it for drop. */
  | { t: 'pass'; thrower: string; result: PassResult; receiver?: string }
  /** Outcome of an opponent possession. player = our defender for d/callahan. */
  | { t: 'opp'; result: OppResult; player?: string }
  /** One completed opponent pass (optional, for counting their passes). */
  | { t: 'oppPass' }
  | { t: 'half' }

export type Phase = 'line' | 'pull' | 'pickup' | 'offense' | 'defense'

export interface PointRecord {
  index: number
  /** Everyone who was on the line at some point during the point. */
  players: string[]
  startedOnOffense: boolean | null
  scoredBy: 'us' | 'them' | null
  events: MatchEvent[]
}

export interface MatchState {
  phase: Phase
  scoreUs: number
  scoreThem: number
  line: string[]
  thrower: string | null
  lastScoredBy: 'us' | 'them' | null
  halfDone: boolean
  points: PointRecord[]
  /** Completed passes in the current possession, oldest first (for hockey assists). */
  chain: string[]
}

export const initialState = (): MatchState => ({
  phase: 'line',
  scoreUs: 0,
  scoreThem: 0,
  line: [],
  thrower: null,
  lastScoredBy: null,
  halfDone: false,
  points: [],
  chain: [],
})

function endPoint(s: MatchState, by: 'us' | 'them') {
  const p = s.points.at(-1)
  if (p) p.scoredBy = by
  if (by === 'us') s.scoreUs++
  else s.scoreThem++
  s.lastScoredBy = by
  s.phase = 'line'
  s.thrower = null
  s.chain = []
}

/** Applies one event to the state (mutates and returns it). */
export function apply(s: MatchState, e: MatchEvent): MatchState {
  const point = s.points.at(-1)
  if (e.t !== 'line' && e.t !== 'half' && point) point.events.push(e)

  switch (e.t) {
    case 'line': {
      s.line = [...e.players]
      if (s.phase === 'line') {
        s.points.push({
          index: s.points.length + 1,
          players: [...e.players],
          startedOnOffense: null,
          scoredBy: null,
          events: [e],
        })
        s.phase = 'pull'
      } else if (point) {
        point.events.push(e)
        for (const id of e.players) if (!point.players.includes(id)) point.players.push(id)
        if (s.thrower && !s.line.includes(s.thrower)) s.thrower = null
        if (s.phase === 'offense' && !s.thrower) s.phase = 'pickup'
      }
      break
    }
    case 'half':
      s.halfDone = true
      break
    case 'pull':
      if (point) point.startedOnOffense = e.by === 'them'
      s.phase = e.by === 'us' ? 'defense' : 'pickup'
      break
    case 'pickup':
      s.thrower = e.player
      s.chain = []
      s.phase = 'offense'
      break
    case 'pass':
      switch (e.result) {
        case 'completed':
          s.chain.push(e.thrower)
          s.thrower = e.receiver ?? null
          break
        case 'point':
          endPoint(s, 'us')
          break
        default:
          s.thrower = null
          s.chain = []
          s.phase = 'defense'
      }
      break
    case 'opp':
      if (e.result === 'point') endPoint(s, 'them')
      else if (e.result === 'callahan') endPoint(s, 'us')
      else s.phase = 'pickup'
      break
  }
  return s
}

export function replay(events: MatchEvent[]): MatchState {
  return events.reduce(apply, initialState())
}

/** Which team should pull next: the team that just scored, or null if unknown. */
export function suggestedPuller(s: MatchState): 'us' | 'them' | null {
  return s.lastScoredBy
}
