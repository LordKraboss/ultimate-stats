import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Player } from './db'

export function Screen({ title, back, actions, wide, children }: { title: ReactNode; back?: string; actions?: ReactNode; wide?: boolean; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className={wide ? 'screen wide' : 'screen'}>
      <header className="bar">
        {back != null ? (
          <a className="icon-btn" href={back} aria-label={t('common.back')}>
            ‹
          </a>
        ) : (
          <span className="icon-btn" />
        )}
        <h1>{title}</h1>
        <div className="bar-actions">{actions}</div>
      </header>
      <main>{children}</main>
    </div>
  )
}

export const playerLabel = (p?: Player) => (p ? (p.number ? `${p.number} · ${p.name}` : p.name) : '?')

export function PlayerGrid({
  players,
  selected = [],
  onTap,
  disabled = [],
}: {
  players: Player[]
  selected?: string[]
  onTap: (id: string) => void
  disabled?: string[]
}) {
  return (
    <div className="grid">
      {players.map((p) => (
        <button
          key={p.id}
          className={'player' + (selected.includes(p.id) ? ' on' : '')}
          disabled={disabled.includes(p.id)}
          onClick={() => onTap(p.id)}
        >
          {p.number && <span className="num">{p.number}</span>}
          <span className="name">{p.name}</span>
        </button>
      ))}
    </div>
  )
}

export const pct = (v: number | null) => (v == null ? '–' : `${Math.round(v * 100)}%`)
