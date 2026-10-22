import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { db, exportBackup, type Backup } from '../db'
import { saveFile } from '../export'
import { parseBackup } from '../transfer'
import { Screen } from '../ui'
import ImportPreview from './Import'

export default function Home() {
  const { t } = useTranslation()
  const tournaments = useLiveQuery(() => db.tournaments.orderBy('createdAt').reverse().toArray(), [])
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [pending, setPending] = useState<Backup | null>(null)

  const backup = async () => {
    const data = await exportBackup()
    await saveFile(`ultimate-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data), 'application/json')
  }

  const restore = async (file: File) => {
    try {
      setPending(parseBackup(await file.text()))
      setMsg(null)
    } catch {
      setMsg(t('home.restoreFailed'))
    }
  }

  if (pending) return <ImportPreview data={pending} onDone={() => setPending(null)} />

  return (
    <Screen title={t('app.name')}>
      <div className="row">
        <a className="btn primary grow" href="#/t/new">
          {t('home.newTournament')}
        </a>
        <a className="btn grow" href="#/players">
          {t('home.players')}
        </a>
      </div>

      <h2>{t('home.tournaments')}</h2>
      {tournaments?.length === 0 && <p className="muted">{t('home.empty')}</p>}
      <ul className="list">
        {tournaments?.map((tn) => (
          <li key={tn.id}>
            <a href={`#/t/${tn.id}`}>
              <strong>{tn.name}</strong>
              <span className="muted">
                {tn.teamName} · {t(`surface.${tn.surface}`)} · {t('tournament.perLine', { n: tn.playersPerLine })}
                {tn.startDate ? ` · ${tn.startDate}` : ''}
              </span>
            </a>
          </li>
        ))}
      </ul>

      {!!tournaments?.length && (
        <a className="btn" href="#/stats">
          {t('home.allStats')}
        </a>
      )}

      <h2>{t('home.backup')}</h2>
      <p className="muted">{t('home.backupHelp')}</p>
      <div className="row">
        <button className="btn grow" onClick={backup}>
          {t('home.exportBackup')}
        </button>
        <button className="btn grow" onClick={() => fileRef.current?.click()}>
          {t('home.importBackup')}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) restore(f)
            e.target.value = ''
          }}
        />
      </div>
      {msg && <p className="note">{msg}</p>}
    </Screen>
  )
}
