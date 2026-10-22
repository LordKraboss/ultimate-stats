import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { db, type Backup } from '../db'
import { NEW, applyImport, planImport, type ImportPlan, type ImportResult } from '../transfer'
import { Screen, playerLabel } from '../ui'
import { byName } from './Players'

export default function ImportPreview({ data, onDone }: { data: Backup; onDone: () => void }) {
  const { t } = useTranslation()
  const localPlayers = useLiveQuery(() => db.players.toArray().then((ps) => ps.sort(byName)), [])
  const localTournaments = useLiveQuery(() => db.tournaments.toArray(), [])
  const localMatchIds = useLiveQuery(() => db.matches.toCollection().primaryKeys(), [])
  const [plan, setPlan] = useState<ImportPlan | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)

  useEffect(() => {
    planImport(data).then(setPlan)
  }, [data])

  if (!plan || !localPlayers || !localTournaments || !localMatchIds) return null

  const tName = new Map(data.tournaments.map((x) => [x.id, x.name]))

  if (result)
    return (
      <Screen title={t('import.title')}>
        <p className="note">{t('import.done', { ...result })}</p>
        <button className="btn primary block" onClick={onDone}>
          {t('common.ok')}
        </button>
      </Screen>
    )

  return (
    <Screen title={t('import.title')}>
      <p className="muted">{t('import.help')}</p>

      <h2>{t('import.matches', { n: data.matches.length })}</h2>
      <ul className="list">
        {data.matches.map((m) => (
          <li key={m.id} className="pad">
            <strong>
              {t('match.vs')} {m.opponent}
            </strong>
            <span className="muted">
              {tName.get(m.tournamentId)} · {m.date}
              {localMatchIds.includes(m.id) ? ` · ${t('import.replaces')}` : ''}
            </span>
          </li>
        ))}
      </ul>

      <h2>{t('import.tournaments')}</h2>
      {data.tournaments.map((tn) => (
        <label key={tn.id} className="field">
          <span>{tn.name}</span>
          <select
            value={plan.tournaments[tn.id]}
            onChange={(e) => setPlan({ ...plan, tournaments: { ...plan.tournaments, [tn.id]: e.target.value } })}
          >
            <option value={NEW}>{t('import.createTournament')}</option>
            {localTournaments.map((l) => (
              <option key={l.id} value={l.id}>
                {t('import.addTo', { name: l.name })}
              </option>
            ))}
          </select>
        </label>
      ))}

      <h2>{t('import.players')}</h2>
      <p className="muted small">{t('import.playersHelp')}</p>
      {data.players.map((p) => (
        <label key={p.id} className="map-row">
          <span>{playerLabel(p)}</span>
          <select
            value={plan.players[p.id]}
            onChange={(e) => setPlan({ ...plan, players: { ...plan.players, [p.id]: e.target.value } })}
          >
            <option value={NEW}>{t('import.newPlayer')}</option>
            {localPlayers.map((l) => (
              <option key={l.id} value={l.id}>
                = {playerLabel(l)}
              </option>
            ))}
          </select>
        </label>
      ))}

      <button className="btn primary block big" onClick={async () => setResult(await applyImport(data, plan))}>
        {t('import.confirm')}
      </button>
      <button className="btn block ghost" onClick={onDone}>
        {t('common.cancel')}
      </button>
    </Screen>
  )
}
