import { describe, expect, it } from 'vitest'
import { replay, type MatchEvent } from './engine'
import { computeStats, completionPct, plusMinus } from './stats'

const line = ['a', 'b', 'c', 'd', 'e']
const events: MatchEvent[] = [
  // Point 1: they pull, we score a -> b -> c -> d (point)
  { t: 'line', players: line },
  { t: 'pull', by: 'them', brick: true },
  { t: 'pickup', player: 'a' },
  { t: 'pass', thrower: 'a', result: 'completed', receiver: 'b' },
  { t: 'pass', thrower: 'b', result: 'completed', receiver: 'c' },
  { t: 'pass', thrower: 'c', result: 'point', receiver: 'd' },
  // Point 2: we pull (e, no brick), they turn it, we drop, they score
  { t: 'line', players: line },
  { t: 'pull', by: 'us', puller: 'e', brick: false },
  { t: 'opp', result: 'throwaway' },
  { t: 'pickup', player: 'b' },
  { t: 'pass', thrower: 'b', result: 'drop', receiver: 'c' },
  { t: 'opp', result: 'point' },
  // Point 3: we pull, D by a, we throw away, Callahan by e
  { t: 'line', players: line },
  { t: 'pull', by: 'us', puller: 'e', brick: true },
  { t: 'opp', result: 'd', player: 'a' },
  { t: 'pickup', player: 'a' },
  { t: 'pass', thrower: 'a', result: 'throwaway' },
  { t: 'opp', result: 'callahan', player: 'e' },
]

describe('replay', () => {
  it('tracks score and phase', () => {
    const s = replay(events)
    expect([s.scoreUs, s.scoreThem]).toEqual([2, 1])
    expect(s.phase).toBe('line')
    expect(s.points.map((p) => [p.startedOnOffense, p.scoredBy])).toEqual([
      [true, 'us'],
      [false, 'them'],
      [false, 'us'],
    ])
  })
  it('makes the receiver the new thrower', () => {
    const s = replay(events.slice(0, 5))
    expect(s.thrower).toBe('c')
    expect(s.phase).toBe('offense')
  })
})

describe('stats', () => {
  const { players, total } = computeStats([{ matchId: 'm', label: 'vs X', events }])
  it('credits goals, assists and hockey assists', () => {
    expect(players.get('d')!.goals).toBe(1)
    expect(players.get('c')!.assists).toBe(1)
    expect(players.get('b')!.hockeyAssists).toBe(1)
    expect(players.get('e')!.goals).toBe(1)
    expect(players.get('e')!.callahans).toBe(1)
  })
  it('charges drops to the receiver, not the thrower', () => {
    expect(players.get('c')!.drops).toBe(1)
    expect(completionPct(players.get('b')!)).toBe(1)
    expect(plusMinus(players.get('a')!)).toBe(0)
  })
  it('computes team rates', () => {
    expect(total).toMatchObject({ oPoints: 1, holds: 1, dPoints: 2, breaks: 1, ds: 2, oppErrors: 1, pullsUs: 2, bricksUs: 1, pullsThem: 1, bricksThem: 1, turnovers: 2 })
    expect(players.get('e')!.pulls).toBe(2)
    expect(players.get('a')!.pointsPlayed).toBe(3)
  })
})

describe('plus/minus', () => {
  it('counts a defended throw as a minus but keeps Ds as a plus', () => {
    const ev: MatchEvent[] = [
      { t: 'line', players: line },
      { t: 'pull', by: 'them', brick: false },
      { t: 'pickup', player: 'a' },
      { t: 'pass', thrower: 'a', result: 'defended' },
      { t: 'opp', result: 'd', player: 'a' },
    ]
    const { players } = computeStats([{ matchId: 'm', label: 'x', events: ev }])
    expect(players.get('a')!.defended).toBe(1)
    expect(plusMinus(players.get('a')!)).toBe(0)
  })
})
