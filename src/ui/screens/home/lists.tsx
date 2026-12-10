// Listas y tarjetas de datos de Inicio: últimos movimientos (selección para sumar y juntar), atajos, futuro y el gasto recién pegado (HomeScreen.kt).
import { tick } from '../../../native/haptics'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import type { Account, Category, Expense, Income, Transfer } from '../../../data/models'
import type { LocalDate } from '../../../data/dates'
import { dayLabel } from '../../../data/dates'
import { Events, SPEND_TAG_INFO, spendTag } from '../../../domain'
import { AccountLogo, LineChart, SERIES_COLORS, useMoney } from '../../components'
import { Icon } from '../../icons'
import { useNav } from '../../nav'
import { AmountTrailing, MerchantLogo, prettyDate, Tile } from './shared'
import type { HomePick, Picks } from './selection'

type Move =
  | { kind: 'out'; e: Expense; day: number; created: number }
  | { kind: 'in'; i: Income; day: number; created: number }
  | { kind: 'moved'; t: Transfer; day: number; created: number }

/**
 * Nada más entrar: los últimos movimientos de todas tus cuentas y de dónde salen o adónde van.
 * Como en Movimientos: mantén pulsado cualquier movimiento y toca otros; abajo sale la suma y "Juntar" (HomeSelectionBar).
 */
export function RecentMovesCard({ expenses, incomes, transfers, accounts, picked, onToggle }: {
  expenses: Expense[]; incomes: Income[]; transfers: Transfer[]; accounts: Account[]; picked: Picks; onToggle: (p: HomePick) => void
}) {
  const m = useMoney()
  const nav = useNav()
  const [showAll, setShowAll] = useState(false)
  const selecting = Object.keys(picked).length > 0
  const moves = useMemo(() => ([
    ...expenses.map((e): Move => ({ kind: 'out', e, day: e.epochDay, created: e.createdAt })),
    ...incomes.map((i): Move => ({ kind: 'in', i, day: i.epochDay, created: i.createdAt })),
    ...transfers.map((t): Move => ({ kind: 'moved', t, day: t.epochDay, created: t.createdAt })),
  ]).sort((a, b) => b.day - a.day || b.created - a.created), [expenses, incomes, transfers])
  const name = (id: number | null | undefined) => accounts.find((a) => a.id === id)?.name

  return (
    <div className="card hm-list-card">
      <div className="row" style={{ padding: '16px 16px 4px' }}>
        <div className="grow">
          <div style={{ fontSize: 20, fontWeight: 600 }}>Últimos movimientos</div>
          <div className="small muted">De todas tus cuentas</div>
        </div>
        {moves.length > 6 && <button className="link-btn" style={{ padding: 8 }} onClick={() => setShowAll(!showAll)}>{showAll ? 'Ver menos' : 'Ver más'}</button>}
      </div>
      {moves.length === 0 && <div className="small muted" style={{ padding: 16 }}>Aún no hay movimientos. Pulsa + para apuntar un gasto o pega el aviso de un pago de tu banco.</div>}
      <div className="hm-moves">
        {moves.slice(0, showAll ? 25 : 6).map((mv) => {
          if (mv.kind === 'out') {
            const e = mv.e
            const t = spendTag(e)
            const acc = name(e.accountId)
            const parts = Events.parse(e.rawText)
            const item: HomePick = { key: 'e' + e.id, kind: 'EXPENSE', amount: -e.amount, title: e.note || SPEND_TAG_INFO[t].label, tag: t, epochDay: e.epochDay, createdAt: e.createdAt }
            return (
              <MoveRow key={item.key} selected={item.key in picked}
                onTap={() => (selecting ? onToggle(item) : nav.edit({ name: 'expense', expense: e }))}
                onLong={() => onToggle(item)}
                leading={<MerchantLogo note={e.note} tag={t} size={40} />}
                title={e.note || SPEND_TAG_INFO[t].label}
                subtitle={[dayLabel(e.epochDay), e.notMine ? 'con dinero de otro' : null, parts ? `${parts.length} pagos` : null, acc ? `de ${acc}` : 'sin cuenta', e.fromCard ? 'tarjeta' : null].filter(Boolean).join(' · ')}
                trailing={<AmountTrailing text={'−' + m.fmt(e.amount)} sub={SPEND_TAG_INFO[t].label} />} />
            )
          }
          if (mv.kind === 'in') {
            const i = mv.i
            const acc = name(i.accountId)
            const item: HomePick = { key: 'i' + i.id, kind: 'INCOME', amount: i.amount, title: i.note || 'Ingreso', tag: null, epochDay: i.epochDay, createdAt: i.createdAt }
            return (
              <MoveRow key={item.key} selected={item.key in picked}
                onTap={() => (selecting ? onToggle(item) : nav.edit({ name: 'income', income: i }))}
                onLong={() => onToggle(item)}
                leading={<Tile icon="work" color="var(--gain)" size={40} round />}
                title={i.note || 'Ingreso'}
                subtitle={[dayLabel(i.epochDay), i.notMine ? 'no es tuyo' : null, acc ? `a ${acc}` : 'ya estaba en el saldo'].filter(Boolean).join(' · ')}
                trailing={<AmountTrailing text={'+' + m.fmt(i.amount)} sub={i.notMine ? 'De otro' : 'Ingreso'} color={i.notMine ? 'var(--muted)' : 'var(--gain)'} />} />
            )
          }
          const tr = mv.t
          const from = accounts.find((a) => a.id === tr.fromAccountId)
          const item: HomePick = { key: 't' + tr.id, kind: 'TRANSFER', amount: tr.amount, title: tr.note || 'Transferencia', tag: null, epochDay: tr.epochDay, createdAt: tr.createdAt }
          return (
            <MoveRow key={item.key} selected={item.key in picked}
              onTap={() => (selecting ? onToggle(item) : from ? nav.open({ name: 'account', accountId: from.id }) : undefined)}
              onLong={() => onToggle(item)}
              leading={<Tile icon="swap" color={SERIES_COLORS[1]} size={40} round />}
              title={tr.note || 'Transferencia'}
              subtitle={`${dayLabel(tr.epochDay)} · ${from?.name ?? '?'} → ${name(tr.toAccountId) ?? '?'}`}
              trailing={<AmountTrailing text={m.fmt(tr.amount)} sub="Transferencia" color={SERIES_COLORS[1]} />} />
          )
        })}
      </div>
      <div style={{ height: 8 }} />
      {!selecting && moves.length > 0 && (
        <div className="tiny muted" style={{ padding: '0 16px 16px' }}>Mantén pulsado un movimiento para sumar o juntar varios</div>
      )}
    </div>
  )
}

/** Fila que se abre al tocarla y se selecciona al mantenerla pulsada (combinedClickable de ListRow). */
function MoveRow({ leading, title, subtitle, trailing, onTap, onLong, selected }: {
  leading: ReactNode; title: string; subtitle: string; trailing: ReactNode; onTap?: () => void; onLong?: () => void; selected?: boolean
}) {
  const timer = useRef<number | null>(null)
  const fired = useRef(false)
  const start = useRef<[number, number] | null>(null)
  const clear = () => { if (timer.current != null) { window.clearTimeout(timer.current); timer.current = null } }
  const long = () => {
    fired.current = true
    clear()
    tick()
    onLong?.()
  }
  return (
    <div className={`list-item hm-move ${onTap ? 'clickable' : ''} ${selected ? 'selected' : ''}`}
      role={onTap ? 'button' : undefined} tabIndex={onTap ? 0 : undefined}
      aria-pressed={onLong ? !!selected : undefined}
      onPointerDown={onLong ? (e) => {
        fired.current = false
        start.current = [e.clientX, e.clientY]
        clear()
        timer.current = window.setTimeout(long, 450)
      } : undefined}
      onPointerMove={onLong ? (e) => {
        const s = start.current
        if (s && Math.hypot(e.clientX - s[0], e.clientY - s[1]) > 8) clear()
      } : undefined}
      onPointerUp={clear} onPointerCancel={clear} onPointerLeave={clear}
      onContextMenu={onLong ? (e) => { e.preventDefault(); if (!fired.current) long() } : undefined}
      onClick={() => { if (fired.current) { fired.current = false; return } onTap?.() }}
      onKeyDown={onTap ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap() } } : undefined}>
      {leading}
      <div className="grow">
        <div className="t ellipsis">{title}</div>
        <div className="s hm-clamp2">{subtitle}</div>
      </div>
      {trailing}
    </div>
  )
}

/** Atajo de dos columnas ("¿Me lo compro?", "Análisis"). */
export function ShortcutCard({ title, sub, icon, color, onClick }: { title: string; sub: string; icon: string; color: string; onClick: () => void }) {
  return (
    <button className="card tight hm-shortcut" onClick={onClick}>
      <Tile icon={icon} color={color} size={40} />
      <div className="ellipsis" style={{ fontWeight: 600, marginTop: 8 }}>{title}</div>
      <div className="small muted ellipsis">{sub}</div>
    </button>
  )
}

/** "Tu futuro": saldo previsto de los próximos 30 días. */
export function FutureMiniCard({ points, onOpen }: { points: Array<[LocalDate, number]>; onOpen: () => void }) {
  const m = useMoney()
  if (points.length === 0) return null
  const end = points[points.length - 1]
  const negative = points.find((p) => p[1] < 0)
  return (
    <div className="card clickable" role="button" onClick={onOpen}>
      <div className="row">
        <div className="grow">
          <div style={{ fontSize: 18, fontWeight: 600 }}>Tu futuro</div>
          <div className="small" style={{ color: negative ? 'var(--loss)' : 'var(--muted)' }}>
            {negative ? `Ojo: ${prettyDate(negative[0]).toLowerCase()} te quedarías en ${m.fmt(negative[1])}` : `En 30 días tendrás ≈ ${m.fmt(end[1])} disponibles`}
          </div>
        </div>
        <Icon name="line" style={{ color: 'var(--muted)' }} />
      </div>
      <div style={{ marginTop: 8 }}>
        <LineChart values={points.map((p) => p[1])} color={negative ? 'var(--loss)' : 'var(--gain)'} height={72} />
      </div>
    </div>
  )
}

/** Un pago apuntado solo hace poco (desde el aviso pegado): para revisarlo. */
export function DetectedCard({ e, categories }: { e: Expense; categories: Category[] }) {
  const m = useMoney()
  const nav = useNav()
  return (
    <div className="card tight clickable" role="button" onClick={() => nav.edit({ name: 'expense', expense: e })}>
      <div className="row">
        <AccountLogo name={e.note || '?'} size={40} />
        <div className="grow">
          <div className="small muted">Gasto detectado{e.sourceApp ? ` · ${e.sourceApp}` : ''}</div>
          <div style={{ fontWeight: 700 }}>{e.note} · {m.fmt(e.amount)} · {categories.find((c) => c.id === e.categoryId)?.name ?? ''}</div>
        </div>
        <span className="gain" style={{ fontWeight: 600 }}>Revisar</span>
      </div>
    </div>
  )
}
