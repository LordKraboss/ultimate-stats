import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { db, matchEvents, newId } from '../db'
import { replay } from '../engine'
import { go } from '../router'
import { Screen } from '../ui'

export default function TournamentPage({ id }: { id: string }) {
  const { t } = useTranslation()
  const tn = useLiveQuery(() => db.tournaments.get(id), [id])
  const matches = useLiveQuery(async () => {
    const ms = await db.matches.where('tournamentId').equals(id).sortBy('createdAt')
    return Promise.all(ms.map(async (m) => ({ ...m, state: replay(await matchEvents(m.id)) })))
  }, [id])
  const [opponent, setOpponent] = useState('')

  if (!tn) return null

  const create = async () => {
    const mid = newId()
    await db.matches.add({
      id: mid,
      tournamentId: id,
      opponent: opponent.trim(),
      date: new Date().toISOString().slice(0, 10),
      finished: false,
      createdAt: Date.now(),
    })
    go(`/m/${mid}`)
  }

  return (
    <Screen
      title={tn.name}
      back="#/"
      actions={
        <a className="btn small" href={`#/t/${id}/edit`}>
          {t('common.edit')}
        </a>
      }
    >
      <p className="muted">
        {tn.teamName} · {t(`surface.${tn.surface}`)} · {t('tournament.perLine', { n: tn.playersPerLine })} ·{' '}
        {t('tournament.playersCount', { n: tn.roster.length })}
      </p>

      <h2>{t('match.new')}</h2>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault()
          if (opponent.trim()) create()
        }}
      >
        <span className="vs">
          {tn.teamName} {t('match.vs')}
        </span>
        <input className="grow" placeholder={t('match.opponent')} value={opponent} onChange={(e) => setOpponent(e.target.value)} />
        <button className="btn primary" disabled={!opponent.trim()}>
          {t('match.start')}
        </button>
      </form>

      <h2>{t('match.list')}</h2>
      {matches?.length === 0 && <p className="muted">{t('match.empty')}</p>}
      <ul className="list">
        {matches?.map((m) => (
          <li key={m.id}>
            <a href={`#/m/${m.id}`}>
              <strong>
                {t('match.vs')} {m.opponent}
              </strong>
              <span className="score-chip">
                {m.state.scoreUs} – {m.state.scoreThem}
              </span>
              <span className="muted">
                {m.date} · {m.finished ? t('match.finished') : t('match.inProgress')}
              </span>
            </a>
          </li>
        ))}
      </ul>
      {!!matches?.length && (
        <a className="btn block" href={`#/stats?t=${id}`}>
          {t('stats.tournament')}
        </a>
      )}
    </Screen>
  )
}
