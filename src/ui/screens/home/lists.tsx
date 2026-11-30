// Listas y tarjetas de datos de Inicio: últimos movimientos (con "Juntar"), atajos, futuro y el gasto recién pegado (HomeScreen.kt).
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Account, Category, Expense, Income, Transfer } from '../../../data/models'
import type { LocalDate } from '../../../data/dates'
import { dayLabel, dayOfWeek, ofEpochDay, WEEKDAYS } from '../../../data/dates'
import { Events, SPEND_TAG_INFO, spendTag } from '../../../domain'
import { AccountLogo, Button, LineChart, SERIES_COLORS, useMoney } from '../../components'
import { Icon } from '../../icons'
import { useNav } from '../../nav'
import { AmountTrailing, MerchantLogo, prettyDate, Tile } from './shared'

type Move =
  | { kind: 'out'; e: Expense; day: number; created: number }
  | { kind: 'in'; i: Income; day: number; created: number }
  | { kind: 'moved'; t: Transfer; day: number; created: number }

/** Nada más entrar: los últimos movimientos de todas tus cuentas y de dónde salen o adónde van. */
export function RecentMovesCard({ expenses, incomes, transfers, accounts, onMerge }: {
  expenses: Expense[]; incomes: Income[]; transfers: Transfer[]; accounts: Account[]; onMerge: (ids: number[], name: string) => void
}) {
  const m = useMoney()
  const nav = useNav()
  const [showAll, setShowAll] = useState(false)
  // Mantén pulsado un gasto y toca otros para juntarlos en un evento ("Cine jueves").
  const [picked, setPicked] = useState<Set<number>>(() => new Set())
  const [naming, setNaming] = useState(false)
  const toggle = (id: number) => setPicked((cur) => {
    const next = new Set(cur)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })
  const moves = useMemo(() => ([
    ...expenses.map((e): Move => ({ kind: 'out', e, day: e.epochDay, created: e.createdAt })),
    ...incomes.map((i): Move => ({ kind: 'in', i, day: i.epochDay, created: i.createdAt })),
    ...transfers.map((t): Move => ({ kind: 'moved', t, day: t.epochDay, created: t.createdAt })),
  ]).sort((a, b) => b.day - a.day || b.created - a.created), [expenses, incomes, transfers])
  const name = (id: number | null | undefined) => accounts.find((a) => a.id === id)?.name
  const sel = expenses.filter((e) => picked.has(e.id))
  const selTotal = sel.reduce((a, e) => a + e.amount, 0)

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
            return (
              <MoveRow key={'e' + e.id} selected={picked.has(e.id)}
                onTap={() => (picked.size > 0 ? toggle(e.id) : nav.edit({ name: 'expense', expense: e }))}
                onLong={() => toggle(e.id)}
                leading={<MerchantLogo note={e.note} tag={t} size={40} />}
                title={e.note || SPEND_TAG_INFO[t].label}
                subtitle={[dayLabel(e.epochDay), e.notMine ? 'con dinero de otro' : null, parts ? `${parts.length} pagos` : null, acc ? `de ${acc}` : 'sin cuenta', e.fromCard ? 'tarjeta' : null].filter(Boolean).join(' · ')}
                trailing={<AmountTrailing text={'−' + m.fmt(e.amount)} sub={SPEND_TAG_INFO[t].label} />} />
            )
          }
          if (mv.kind === 'in') {
            const i = mv.i
            const acc = name(i.accountId)
            return (
              <MoveRow key={'i' + i.id} onTap={() => nav.edit({ name: 'income', income: i })}
                leading={<Tile icon="work" color="var(--gain)" size={40} round />}
                title={i.note || 'Ingreso'}
                subtitle={[dayLabel(i.epochDay), i.notMine ? 'no es tuyo' : null, acc ? `a ${acc}` : 'ya estaba en el saldo'].filter(Boolean).join(' · ')}
                trailing={<AmountTrailing text={'+' + m.fmt(i.amount)} sub={i.notMine ? 'De otro' : 'Ingreso'} color={i.notMine ? 'var(--muted)' : 'var(--gain)'} />} />
            )
          }
          const tr = mv.t
          const from = accounts.find((a) => a.id === tr.fromAccountId)
          return (
            <MoveRow key={'t' + tr.id} onTap={from ? () => nav.open({ name: 'account', accountId: from.id }) : undefined}
              leading={<Tile icon="swap" color={SERIES_COLORS[1]} size={40} round />}
              title={tr.note || 'Transferencia'}
              subtitle={`${dayLabel(tr.epochDay)} · ${from?.name ?? '?'} → ${name(tr.toAccountId) ?? '?'}`}
              trailing={<AmountTrailing text={m.fmt(tr.amount)} sub="Transferencia" color={SERIES_COLORS[1]} />} />
          )
        })}
      </div>
      <div style={{ height: 8 }} />
      {picked.size > 0 ? (
        <div className="hm-merge-bar" role="region" aria-label="Gastos seleccionados">
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="hm-merge-count">{sel.length} {sel.length === 1 ? 'gasto' : 'gastos'}</div>
            <div className="hm-merge-total num ellipsis">{m.fmt(selTotal)}</div>
          </div>
          {sel.length >= 2 && <button className="hm-merge-btn go" onClick={() => setNaming(true)}>Juntar</button>}
          <button className="hm-merge-btn" onClick={() => setPicked(new Set())}>Cancelar</button>
        </div>
      ) : moves.length > 0 && (
        <div className="tiny muted" style={{ padding: '0 16px 16px' }}>Mantén pulsado un gasto y toca otros para juntarlos</div>
      )}
      {naming && (
        <EventNameDialog count={sel.length} total={selTotal} suggestion={suggestName(sel)}
          onClose={() => setNaming(false)}
          onSave={(n) => { onMerge([...picked], n); setPicked(new Set()); setNaming(false) }} />
      )}
    </div>
  )
}

/** "Cine jueves": el tipo del primer pago (o su comercio) y el día de la semana. */
function suggestName(sel: Expense[]): string {
  if (sel.length === 0) return 'Evento'
  const f = sel.reduce((a, b) => (b.createdAt < a.createdAt ? b : a))
  const t = spendTag(f)
  const what = t !== 'OTHER' ? SPEND_TAG_INFO[t].label : f.note
  return `${what} ${WEEKDAYS[dayOfWeek(ofEpochDay(f.epochDay)) - 1]}`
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
    try { navigator.vibrate?.(10) } catch { /* sin vibración */ }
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

/** Pide el nombre del evento al juntar pagos ("Cine jueves"). EventNameDialog de MovesUi.kt. */
function EventNameDialog({ count, total, suggestion, onClose, onSave }: { count: number; total: number; suggestion: string; onClose: () => void; onSave: (name: string) => void }) {
  const m = useMoney()
  const [name, setName] = useState(suggestion)
  const save = () => { if (name.trim()) onSave(name.trim()) }
  return createPortal(
    <>
      <div className="scrim dialog-scrim" onClick={onClose} />
      <form className="dialog" role="alertdialog" aria-modal="true" aria-label="Juntar en un evento" onSubmit={(e) => { e.preventDefault(); save() }}
        onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}>
        <div className="title">Juntar en un evento</div>
        <div className="small muted">{count} pagos · {m.fmt(total)}. Quedan como uno solo, con el desglose dentro.</div>
        <div className="field">
          <input aria-label="Nombre (Cine jueves, Cena con Juanpa…)" placeholder="Nombre (Cine jueves, Cena con Juanpa…)" value={name} autoFocus
            onChange={(e) => setName(e.target.value)} enterKeyHint="done" />
        </div>
        <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
          <Button variant="ghost" small onClick={onClose}>Cancelar</Button>
          <Button small type="submit" disabled={!name.trim()}>Juntar</Button>
        </div>
      </form>
    </>,
    document.body,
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
