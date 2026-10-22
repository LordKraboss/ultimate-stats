// Partial export/import: share some matches with another device (e.g. a friend who
// tracked a match) and merge them into the local data without erasing anything.

import { db, newId, type Backup, type Match, type Player, type StoredEvent, type Tournament } from './db'
import type { MatchEvent } from './engine'

export const NEW = '__new__'

export interface ImportPlan {
  /** Imported player id -> local player id, or NEW to create it. */
  players: Record<string, string>
  /** Imported tournament id -> local tournament id, or NEW to create it. */
  tournaments: Record<string, string>
}

/** Exports the given matches with their tournaments and the players they involve. */
export async function exportMatches(matchIds: string[]): Promise<Backup> {
  const matches = (await db.matches.bulkGet(matchIds)).filter(Boolean) as Match[]
  const tournaments = (await db.tournaments.bulkGet([...new Set(matches.map((m) => m.tournamentId))])).filter(
    Boolean,
  ) as Tournament[]
  const events = await db.events.where('matchId').anyOf(matchIds).sortBy('seq')
  const playerIds = new Set<string>()
  for (const tn of tournaments) tn.roster.forEach((id) => playerIds.add(id))
  for (const e of events) eventPlayers(e.event).forEach((id) => playerIds.add(id))
  const players = (await db.players.bulkGet([...playerIds])).filter(Boolean) as Player[]
  return {
    app: 'ultimate-stats',
    version: 1,
    exportedAt: new Date().toISOString(),
    players,
    tournaments,
    matches,
    events: events.map(({ id: _id, ...rest }) => rest),
  }
}

export function eventPlayers(e: MatchEvent): string[] {
  switch (e.t) {
    case 'line':
      return e.players
    case 'pull':
      return e.puller ? [e.puller] : []
    case 'pickup':
      return [e.player]
    case 'pass':
      return e.receiver ? [e.thrower, e.receiver] : [e.thrower]
    case 'opp':
      return e.player ? [e.player] : []
    default:
      return []
  }
}

export function remapEvent(e: MatchEvent, map: (id: string) => string): MatchEvent {
  switch (e.t) {
    case 'line':
      return { ...e, players: e.players.map(map) }
    case 'pull':
      return e.puller ? { ...e, puller: map(e.puller) } : e
    case 'pickup':
      return { ...e, player: map(e.player) }
    case 'pass':
      return { ...e, thrower: map(e.thrower), ...(e.receiver ? { receiver: map(e.receiver) } : {}) }
    case 'opp':
      return e.player ? { ...e, player: map(e.player) } : e
    default:
      return e
  }
}

const norm = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()

export function parseBackup(text: string): Backup {
  const data = JSON.parse(text)
  if (data?.app !== 'ultimate-stats' || !Array.isArray(data.matches)) throw new Error('not-a-backup')
  return data
}

/** Guesses a mapping: same id first, then same name (ignoring case and accents). */
export async function planImport(data: Backup): Promise<ImportPlan> {
  const localPlayers = await db.players.toArray()
  const localTournaments = await db.tournaments.toArray()
  const players: ImportPlan['players'] = {}
  for (const p of data.players) {
    const match =
      localPlayers.find((l) => l.id === p.id) ??
      localPlayers.find((l) => norm(l.name) === norm(p.name) && (l.number ?? '') === (p.number ?? '')) ??
      localPlayers.find((l) => norm(l.name) === norm(p.name))
    players[p.id] = match?.id ?? NEW
  }
  const tournaments: ImportPlan['tournaments'] = {}
  for (const tn of data.tournaments) {
    const match = localTournaments.find((l) => l.id === tn.id) ?? localTournaments.find((l) => norm(l.name) === norm(tn.name))
    tournaments[tn.id] = match?.id ?? NEW
  }
  return { players, tournaments }
}

export interface ImportResult {
  playersAdded: number
  tournamentsAdded: number
  matchesAdded: number
  matchesReplaced: number
}

/** Merges the imported data. Nothing local is deleted, except the events of a match that is imported again. */
export async function applyImport(data: Backup, plan: ImportPlan): Promise<ImportResult> {
  const result: ImportResult = { playersAdded: 0, tournamentsAdded: 0, matchesAdded: 0, matchesReplaced: 0 }
  await db.transaction('rw', [db.players, db.tournaments, db.matches, db.events], async () => {
    const pMap = new Map<string, string>()
    for (const p of data.players) {
      let target = plan.players[p.id] ?? NEW
      if (target === NEW) {
        target = (await db.players.get(p.id)) ? newId() : p.id
        await db.players.add({ ...p, id: target })
        result.playersAdded++
      }
      pMap.set(p.id, target)
    }
    const mapPlayer = (id: string) => pMap.get(id) ?? id

    const tMap = new Map<string, string>()
    for (const tn of data.tournaments) {
      let target = plan.tournaments[tn.id] ?? NEW
      const roster = tn.roster.map(mapPlayer)
      if (target === NEW) {
        target = (await db.tournaments.get(tn.id)) ? newId() : tn.id
        await db.tournaments.add({ ...tn, id: target, roster })
        result.tournamentsAdded++
      } else {
        const local = await db.tournaments.get(target)
        if (local) await db.tournaments.update(target, { roster: [...new Set([...local.roster, ...roster])] })
      }
      tMap.set(tn.id, target)
    }

    for (const m of data.matches) {
      const tournamentId = tMap.get(m.tournamentId)
      if (!tournamentId) continue
      const existing = await db.matches.get(m.id)
      if (existing) {
        await db.events.where('matchId').equals(m.id).delete()
        result.matchesReplaced++
      } else result.matchesAdded++
      await db.matches.put({ ...m, tournamentId })
      const events: StoredEvent[] = data.events
        .filter((e) => e.matchId === m.id)
        .map(({ id: _id, ...e }) => ({ ...e, event: remapEvent(e.event, mapPlayer) }))
      await db.events.bulkAdd(events)
    }
  })
  return result
}
