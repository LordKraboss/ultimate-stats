import Dexie, { type EntityTable } from 'dexie'
import type { MatchEvent } from './engine'

export type Surface = 'outdoor' | 'indoor' | 'beach'

export interface Player {
  id: string
  name: string
  number?: string
  createdAt: number
}

export interface Tournament {
  id: string
  name: string
  teamName: string
  startDate?: string
  endDate?: string
  playersPerLine: 5 | 7
  surface: Surface
  roster: string[]
  createdAt: number
}

export interface Match {
  id: string
  tournamentId: string
  opponent: string
  date: string
  finished: boolean
  createdAt: number
}

export interface StoredEvent {
  id?: number
  matchId: string
  seq: number
  at: number
  event: MatchEvent
}

export const db = new Dexie('ultimate-stats') as Dexie & {
  players: EntityTable<Player, 'id'>
  tournaments: EntityTable<Tournament, 'id'>
  matches: EntityTable<Match, 'id'>
  events: EntityTable<StoredEvent, 'id'>
}

db.version(1).stores({
  players: 'id, name',
  tournaments: 'id, createdAt',
  matches: 'id, tournamentId, createdAt',
  events: '++id, matchId, [matchId+seq]',
})

export const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36)

export async function matchEvents(matchId: string): Promise<MatchEvent[]> {
  const rows = await db.events.where('[matchId+seq]').between([matchId, Dexie.minKey], [matchId, Dexie.maxKey]).toArray()
  return rows.map((r) => r.event)
}

export async function appendEvent(matchId: string, event: MatchEvent) {
  await db.transaction('rw', db.events, async () => {
    const last = await db.events.where('[matchId+seq]').between([matchId, Dexie.minKey], [matchId, Dexie.maxKey]).last()
    await db.events.add({ matchId, seq: (last?.seq ?? 0) + 1, at: Date.now(), event })
  })
}

export async function undoLast(matchId: string) {
  const last = await db.events.where('[matchId+seq]').between([matchId, Dexie.minKey], [matchId, Dexie.maxKey]).last()
  if (last?.id != null) await db.events.delete(last.id)
}

export async function deleteMatch(matchId: string) {
  await db.transaction('rw', db.matches, db.events, async () => {
    await db.events.where('matchId').equals(matchId).delete()
    await db.matches.delete(matchId)
  })
}

export async function deleteTournament(tournamentId: string) {
  const matches = await db.matches.where('tournamentId').equals(tournamentId).toArray()
  for (const m of matches) await deleteMatch(m.id)
  await db.tournaments.delete(tournamentId)
}

export interface Backup {
  app: 'ultimate-stats'
  version: 1
  exportedAt: string
  players: Player[]
  tournaments: Tournament[]
  matches: Match[]
  events: StoredEvent[]
}

export async function exportBackup(): Promise<Backup> {
  return {
    app: 'ultimate-stats',
    version: 1,
    exportedAt: new Date().toISOString(),
    players: await db.players.toArray(),
    tournaments: await db.tournaments.toArray(),
    matches: await db.matches.toArray(),
    events: (await db.events.toArray()).map(({ id: _id, ...rest }) => rest),
  }
}

/** Merges a backup into the local data. Existing items with the same id are replaced. */
export async function importBackup(data: Backup) {
  if (data?.app !== 'ultimate-stats') throw new Error('not-a-backup')
  await db.transaction('rw', [db.players, db.tournaments, db.matches, db.events], async () => {
    await db.players.bulkPut(data.players)
    await db.tournaments.bulkPut(data.tournaments)
    await db.matches.bulkPut(data.matches)
    const matchIds = data.matches.map((m) => m.id)
    await db.events.where('matchId').anyOf(matchIds).delete()
    await db.events.bulkAdd(data.events.map(({ id: _id, ...rest }) => rest))
  })
}
