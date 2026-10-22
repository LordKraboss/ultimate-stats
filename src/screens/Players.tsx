import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { db, newId, type Player } from '../db'
import { Screen } from '../ui'

export const byName = (a: Player, b: Player) => a.name.localeCompare(b.name)

export function AddPlayer({ onAdded }: { onAdded?: (p: Player) => void }) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [number, setNumber] = useState('')
  const add = async () => {
    if (!name.trim()) return
    const p: Player = { id: newId(), name: name.trim(), number: number.trim() || undefined, createdAt: Date.now() }
    setName('')
    setNumber('')
    await db.players.add(p)
    onAdded?.(p)
  }
  return (
    <form
      className="row"
      onSubmit={(e) => {
        e.preventDefault()
        add()
      }}
    >
      <input className="num-input" inputMode="numeric" placeholder={t('players.number')} value={number} onChange={(e) => setNumber(e.target.value)} />
      <input className="grow" placeholder={t('players.name')} value={name} onChange={(e) => setName(e.target.value)} />
      <button className="btn primary" type="submit" disabled={!name.trim()}>
        {t('common.add')}
      </button>
    </form>
  )
}

export default function Players() {
  const { t } = useTranslation()
  const players = useLiveQuery(() => db.players.toArray().then((ps) => ps.sort(byName)), [])
  const [editing, setEditing] = useState<string | null>(null)

  return (
    <Screen title={t('players.title')} back="#/">
      <p className="muted">{t('players.help')}</p>
      <AddPlayer />
      <ul className="list">
        {players?.map((p) =>
          editing === p.id ? (
            <li key={p.id} className="pad">
              <form
                className="row"
                onSubmit={async (e) => {
                  e.preventDefault()
                  const f = new FormData(e.currentTarget)
                  await db.players.update(p.id, {
                    name: String(f.get('name')).trim() || p.name,
                    number: String(f.get('number')).trim() || undefined,
                  })
                  setEditing(null)
                }}
              >
                <input name="number" className="num-input" defaultValue={p.number} placeholder={t('players.number')} />
                <input name="name" className="grow" defaultValue={p.name} autoFocus />
                <button className="btn primary">{t('common.save')}</button>
              </form>
            </li>
          ) : (
            <li key={p.id}>
              <button className="link-row" onClick={() => setEditing(p.id)}>
                <strong>{p.number ? `${p.number} · ` : ''}{p.name}</strong>
                <span className="muted">{t('common.edit')}</span>
              </button>
            </li>
          ),
        )}
      </ul>
    </Screen>
  )
}
