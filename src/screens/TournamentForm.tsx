import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { db, deleteTournament, newId, type Surface, type Tournament } from '../db'
import { go } from '../router'
import { PlayerGrid, Screen } from '../ui'
import { AddPlayer, byName } from './Players'

const SURFACES: Surface[] = ['outdoor', 'indoor', 'beach']

export default function TournamentForm({ id }: { id?: string }) {
  const { t } = useTranslation()
  const players = useLiveQuery(() => db.players.toArray().then((ps) => ps.sort(byName)), [])
  const [form, setForm] = useState<Omit<Tournament, 'id' | 'createdAt'>>({
    name: '',
    teamName: '',
    playersPerLine: 7,
    surface: 'outdoor',
    roster: [],
  })
  const [loaded, setLoaded] = useState(!id)

  useEffect(() => {
    if (!id) {
      // Reuse the last team name to save typing.
      db.tournaments.orderBy('createdAt').last().then((last) => last && setForm((f) => ({ ...f, teamName: last.teamName })))
      return
    }
    db.tournaments.get(id).then((tn) => {
      if (tn) setForm(tn)
      setLoaded(true)
    })
  }, [id])

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))
  const toggle = (pid: string) =>
    set('roster', form.roster.includes(pid) ? form.roster.filter((x) => x !== pid) : [...form.roster, pid])

  const save = async () => {
    if (id) {
      await db.tournaments.update(id, form)
      go(`/t/${id}`)
    } else {
      const nid = newId()
      await db.tournaments.add({ ...form, id: nid, createdAt: Date.now() })
      go(`/t/${nid}`)
    }
  }

  const valid = form.name.trim() && form.teamName.trim() && form.roster.length >= form.playersPerLine
  if (!loaded) return null

  return (
    <Screen title={id ? t('tournament.edit') : t('tournament.new')} back={id ? `#/t/${id}` : '#/'}>
      <label className="field">
        <span>{t('tournament.name')}</span>
        <input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder={t('tournament.namePlaceholder')} />
      </label>
      <label className="field">
        <span>{t('tournament.team')}</span>
        <input value={form.teamName} onChange={(e) => set('teamName', e.target.value)} />
      </label>
      <div className="row">
        <label className="field grow">
          <span>{t('tournament.start')}</span>
          <input type="date" value={form.startDate ?? ''} onChange={(e) => set('startDate', e.target.value || undefined)} />
        </label>
        <label className="field grow">
          <span>{t('tournament.end')}</span>
          <input type="date" value={form.endDate ?? ''} onChange={(e) => set('endDate', e.target.value || undefined)} />
        </label>
      </div>

      <div className="field">
        <span>{t('tournament.playersOnLine')}</span>
        <div className="seg">
          {([5, 7] as const).map((n) => (
            <button key={n} className={form.playersPerLine === n ? 'on' : ''} onClick={() => set('playersPerLine', n)}>
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>{t('tournament.surface')}</span>
        <div className="seg">
          {SURFACES.map((s) => (
            <button key={s} className={form.surface === s ? 'on' : ''} onClick={() => set('surface', s)}>
              {t(`surface.${s}`)}
            </button>
          ))}
        </div>
      </div>

      <h2>
        {t('tournament.roster')} <span className="muted">({form.roster.length})</span>
      </h2>
      <p className="muted">{t('tournament.rosterHelp', { n: form.playersPerLine })}</p>
      {players && <PlayerGrid players={players} selected={form.roster} onTap={toggle} />}
      <AddPlayer onAdded={(p) => set('roster', [...form.roster, p.id])} />

      <button className="btn primary block" disabled={!valid} onClick={save}>
        {id ? t('common.save') : t('tournament.create')}
      </button>

      {id && (
        <button
          className="btn danger block"
          onClick={async () => {
            if (window.confirm(t('tournament.confirmDelete'))) {
              await deleteTournament(id)
              go('/')
            }
          }}
        >
          {t('tournament.delete')}
        </button>
      )}
    </Screen>
  )
}
