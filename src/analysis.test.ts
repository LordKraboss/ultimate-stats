import { describe, expect, it } from 'vitest'
import type { MatchEvent } from './engine'
import { analyzeGame, selectionReport, sumGames } from './analysis'

const L = ['a', 'b', 'c', 'd', 'e']
const L2 = ['a', 'b', 'f', 'g', 'h']
const g1: MatchEvent[] = [
  // P1 O, held: a -> b -> c scores
  { t: 'line', players: L },
  { t: 'pull', by: 'them', brick: false },
  { t: 'pickup', player: 'a' },
  { t: 'pass', thrower: 'a', result: 'completed', receiver: 'b' },
  { t: 'pass', thrower: 'b', result: 'point', receiver: 'c' },
  // P2 D, they score straight away (first possession)
  { t: 'line', players: L2 },
  { t: 'pull', by: 'us', puller: 'f', brick: true },
  { t: 'oppPass' },
  { t: 'oppPass' },
  { t: 'opp', result: 'point' },
  // P3 O, b throws away, they score: punished; lost O point
  { t: 'line', players: L },
  { t: 'pull', by: 'them', brick: false },
  { t: 'pickup', player: 'b' },
  { t: 'pass', thrower: 'b', result: 'throwaway' },
  { t: 'oppPass' },
  { t: 'opp', result: 'point' },
  // P4 D, they throw away, a drops, D by f, we break
  { t: 'line', players: L2 },
  { t: 'pull', by: 'us', puller: 'f', brick: false },
  { t: 'opp', result: 'throwaway' },
  { t: 'pickup', player: 'a' },
  { t: 'pass', thrower: 'a', result: 'drop', receiver: 'b' },
  { t: 'opp', result: 'd', player: 'f' },
  { t: 'pickup', player: 'a' },
  { t: 'pass', thrower: 'a', result: 'defended' },
  { t: 'opp', result: 'drop' },
  { t: 'pickup', player: 'g' },
  { t: 'pass', thrower: 'g', result: 'point', receiver: 'a' },
]

describe('analyzeGame', () => {
  const g = analyzeGame({ id: 'g1', label: 'X', events: g1 })
  it('derives points', () => {
    expect(g.points.map((p) => [p.offense, p.won])).toEqual([
      [true, true],
      [false, false],
      [true, false],
      [false, true],
    ])
    expect(g.points.map((p) => `${p.scoreUs}-${p.scoreThem}`)).toEqual(['1-0', '1-1', '1-2', '2-2'])
    expect(g.points[1].brick).toBe(true)
    expect(g.points.map((p) => p.oppPasses)).toEqual([0, 2, 1, 0])
    expect([g.oppPasses, g.oppPassPoints]).toEqual([3, 4])
    expect(g.points.map((p) => [p.passes, p.possessions])).toEqual([[2, 1], [0, 0], [1, 1], [3, 3]])
  })
  it('counts team numbers', () => {
    expect([g.holds, g.oPoints, g.breaks, g.dPoints]).toEqual([1, 2, 1, 2])
    expect([g.dTouchedWon, g.dTouched]).toEqual([1, 1])
    expect(g.scoredFirstPossession).toBe(1)
    expect([g.turnovers, g.throwaways, g.defended, g.drops, g.punished]).toEqual([3, 1, 1, 1, 1])
    expect([g.completions, g.passes]).toEqual([3, 6])
    expect([g.ds, g.oppErrors]).toEqual([1, 2])
  })
})

describe('selectionReport', () => {
  const games = [{ id: 'g1', label: 'X', events: g1 }]
  const r = selectionReport(games, games.map(analyzeGame))
  const p = (id: string) => r.players.find((x) => x.playerId === id)!
  it('computes player stats', () => {
    // a: on every point, won 2 lost 2
    expect([p('a').pointsPlayed, p('a').plusMinus]).toEqual([4, 0])
    expect([p('a').throws, p('a').completions, p('a').throwTurnovers, p('a').goals]).toEqual([3, 1, 1, 1])
    expect([p('b').drops, p('b').assists, p('b').throwTurnovers]).toEqual([1, 1, 1])
    expect(p('a').hockeyAssists).toBe(1)
    expect(p('g').hockeyAssists).toBe(0)
    expect([p('f').ds, p('f').pulls, p('f').bricks]).toEqual([1, 2, 1])
  })
  it('computes expected +/- from the selection hold and break rates', () => {
    // hold 1/2, break 1/2; c: 2 O points -> 2*(2*0.5) - 2 = 0; actual 0
    expect(p('c').expected).toBe(0)
    expect(p('c').plusMinus).toBe(0)
  })
  it('lists pairs and connections', () => {
    const ab = r.pairs.find((x) => x.a === 'a' && x.b === 'b')!
    expect([ab.points, ab.plusMinus]).toEqual([4, 0])
    expect(ab.perGame.get('g1')).toEqual({ points: 4, plusMinus: 0 })
    const fg = r.pairs.find((x) => x.a === 'f' && x.b === 'g')!
    expect([fg.points, fg.plusMinus, fg.breaks, fg.dPoints]).toEqual([2, 0, 1, 2])
    expect(r.pairs.length).toBe(10 + 10 - 1) // 5C2 twice, a+b shared
    expect(r.connections[0]).toMatchObject({ passes: 1 })
    expect(r.connections.find((c) => c.thrower === 'g')).toMatchObject({ receiver: 'a', goals: 1 })
  })
  it('sums games', () => {
    expect(sumGames([analyzeGame(games[0]), analyzeGame(games[0])]).turnovers).toBe(6)
  })
})
