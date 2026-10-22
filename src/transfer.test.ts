import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { appendEvent, db, matchEvents, type Backup } from './db'
import { NEW, applyImport, exportMatches, planImport } from './transfer'

const reset = async () => {
  await Promise.all([db.players.clear(), db.tournaments.clear(), db.matches.clear(), db.events.clear()])
}

// Builds the friend's data, exports one match, then switches to "my" data.
async function friendExport(): Promise<Backup> {
  await reset()
  await db.players.bulkAdd([
    { id: 'f-alice', name: 'Alice', number: '7', createdAt: 1 },
    { id: 'f-zoe', name: 'Zoé', createdAt: 1 },
  ])
  await db.tournaments.add({ id: 'f-t', name: 'Paris Open', teamName: 'Frisbeez', playersPerLine: 5, surface: 'beach', roster: ['f-alice', 'f-zoe'], createdAt: 1 })
  await db.matches.bulkAdd([
    { id: 'f-m1', tournamentId: 'f-t', opponent: 'Jockeys', date: '2026-10-20', finished: true, createdAt: 1 },
    { id: 'f-m2', tournamentId: 'f-t', opponent: 'Other', date: '2026-10-20', finished: true, createdAt: 2 },
  ])
  await appendEvent('f-m1', { t: 'line', players: ['f-alice', 'f-zoe'] })
  await appendEvent('f-m1', { t: 'pull', by: 'them', brick: false })
  await appendEvent('f-m1', { t: 'pickup', player: 'f-zoe' })
  await appendEvent('f-m1', { t: 'pass', thrower: 'f-zoe', receiver: 'f-alice', result: 'point' })
  await appendEvent('f-m2', { t: 'line', players: ['f-alice'] })
  const data = JSON.parse(JSON.stringify(await exportMatches(['f-m1'])))
  await reset()
  return data
}

describe('partial export and import', () => {
  let data: Backup
  beforeEach(async () => {
    data = await friendExport()
    await db.players.bulkAdd([
      { id: 'me-alice', name: 'alice', number: '7', createdAt: 1 },
      { id: 'me-bob', name: 'Bob', createdAt: 1 },
    ])
    await db.tournaments.add({ id: 'me-t', name: 'Paris open', teamName: 'Frisbeez', playersPerLine: 5, surface: 'beach', roster: ['me-alice', 'me-bob'], createdAt: 1 })
    await db.matches.add({ id: 'me-m', tournamentId: 'me-t', opponent: 'Mine', date: '2026-10-19', finished: true, createdAt: 1 })
    await appendEvent('me-m', { t: 'line', players: ['me-alice', 'me-bob'] })
  })

  it('exports only the chosen match', () => {
    expect(data.matches.map((m) => m.id)).toEqual(['f-m1'])
    expect(data.events).toHaveLength(4)
    expect(data.players.map((p) => p.id).sort()).toEqual(['f-alice', 'f-zoe'])
  })

  it('matches players and tournaments by name and keeps local data', async () => {
    const plan = await planImport(data)
    expect(plan.players).toEqual({ 'f-alice': 'me-alice', 'f-zoe': NEW })
    expect(plan.tournaments).toEqual({ 'f-t': 'me-t' })
    const r = await applyImport(data, plan)
    expect(r).toEqual({ playersAdded: 1, tournamentsAdded: 0, matchesAdded: 1, matchesReplaced: 0 })
    expect(await db.matches.count()).toBe(2)
    expect((await matchEvents('me-m')).length).toBe(1)
    const imported = await matchEvents('f-m1')
    expect(imported.at(-1)).toEqual({ t: 'pass', thrower: 'f-zoe', receiver: 'me-alice', result: 'point' })
    expect((await db.tournaments.get('me-t'))!.roster).toEqual(['me-alice', 'me-bob', 'f-zoe'])
    expect((await db.matches.get('f-m1'))!.tournamentId).toBe('me-t')
  })

  it('replaces a match imported twice instead of duplicating it', async () => {
    await applyImport(data, await planImport(data))
    const r = await applyImport(data, await planImport(data))
    expect(r).toMatchObject({ matchesAdded: 0, matchesReplaced: 1, playersAdded: 0 })
    expect((await matchEvents('f-m1')).length).toBe(4)
    expect(await db.players.count()).toBe(3)
  })
})
