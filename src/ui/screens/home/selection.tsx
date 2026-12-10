// La selección de movimientos en Inicio (MoveSelection + MoveSelectionBar de MovesUi.kt, Android e44e4e2): mantén pulsado
// cualquier movimiento y toca otros; abajo sale la suma, "Juntar", "Listo" y la edición en bloque (Categoría, Ocultar, Borrar).
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { dayOfWeek, ofEpochDay, WEEKDAYS } from '../../../data/dates'
import type { SpendTag } from '../../../domain'
import { SPEND_TAG_INFO, SPEND_TAG_VALUES } from '../../../domain'
import { Button, useMoney } from '../../components'
import { Icon } from '../../icons'
import { TAG_COLOR, TAG_ICON } from '../budget/spend'

export type PickKind = 'EXPENSE' | 'INCOME' | 'TRANSFER'
/** Un movimiento elegido: "e12", "i3" o "t7"; importe con signo (gastos en negativo, como MoveItem). */
export interface HomePick { key: string; kind: PickKind; amount: number; title: string; tag: SpendTag | null; epochDay: number; createdAt: number }
export type Picks = Record<string, HomePick>

export function HomeSelectionBar({ picked, onDone, onMerge, onBulkTag, onBulkHide, onBulkDelete }: {
  picked: HomePick[]
  onDone: () => void
  onMerge: (ids: number[], name: string) => void
  onBulkTag: (ids: number[], tag: SpendTag) => void
  onBulkHide: (ids: number[]) => void
  onBulkDelete: (ids: number[]) => void
}) {
  const m = useMoney()
  const [pickingTag, setPickingTag] = useState(false)
  const [naming, setNaming] = useState(false)
  if (picked.length === 0) return null
  const expenses = picked.filter((p) => p.kind === 'EXPENSE')
  const expenseIds = expenses.map((p) => Number(p.key.slice(1))).filter((n) => Number.isFinite(n))
  const out = expenses.reduce((a, p) => a - p.amount, 0)
  const inc = picked.filter((p) => p.kind === 'INCOME').reduce((a, p) => a + p.amount, 0)
  const transfers = picked.filter((p) => p.kind === 'TRANSFER').length
  const net = inc - out
  const parts = [
    out > 0 ? `Gastos −${m.fmt(out)}` : null,
    inc > 0 ? `Ingresos +${m.fmt(inc)}` : null,
    transfers > 0 ? `${transfers} ${transfers === 1 ? 'traspaso' : 'traspasos'} (no suma)` : null,
  ].filter(Boolean).join(' · ')
  const done = () => { setPickingTag(false); onDone() }
  return (
    <>
      <div className="hm-selbar" role="region" aria-label="Movimientos seleccionados">
        {/* Editar en bloque (como en Origin): categoría, ocultar o borrar los gastos elegidos. */}
        {expenseIds.length > 0 && (
          <div className="hm-selbar-acts">
            <button type="button" aria-expanded={pickingTag} onClick={() => setPickingTag(!pickingTag)}>Categoría</button>
            <button type="button" onClick={() => { onBulkHide(expenseIds); done() }}>Ocultar</button>
            <button type="button" onClick={() => { onBulkDelete(expenseIds); done() }}>Borrar</button>
          </div>
        )}
        {pickingTag && expenseIds.length > 0 && (
          <div className="hm-selbar-tags">
            {SPEND_TAG_VALUES.map((t) => (
              <button key={t} type="button" onClick={() => { onBulkTag(expenseIds, t); done() }}>
                <Icon name={TAG_ICON[t]} size={16} style={{ color: TAG_COLOR[t] }} />
                <span>{SPEND_TAG_INFO[t].label}</span>
              </button>
            ))}
          </div>
        )}
        <div className="row" style={{ gap: 8 }}>
          <div className="grow" aria-live="polite">
            <div className="hm-selbar-k">{picked.length} {picked.length === 1 ? 'movimiento' : 'movimientos'}</div>
            <div className="num hm-selbar-v ellipsis" style={{ color: net >= 0 ? '#4ADE80' : '#FFFFFF' }}>{(net >= 0 ? '+' : '−') + m.fmt(Math.abs(net))}</div>
            {parts && <div className="hm-selbar-k hm-clamp2">{parts}</div>}
          </div>
          {/* Juntar en un evento: la entrada, las palomitas y la bebida del cine, en un solo "Cine jueves". */}
          {expenseIds.length >= 2 && <button type="button" className="hm-selbar-btn go" onClick={() => setNaming(true)}>Juntar</button>}
          <button type="button" className="hm-selbar-btn" onClick={done}>Listo</button>
        </div>
      </div>
      {naming && (
        <EventNameDialog count={expenses.length} total={out} suggestion={suggestName(expenses)}
          onClose={() => setNaming(false)}
          onSave={(n) => { onMerge(expenseIds, n); setNaming(false); done() }} />
      )}
    </>
  )
}

/** "Cine jueves": el tipo del primer pago (o su comercio) y el día de la semana. */
function suggestName(sel: HomePick[]): string {
  if (sel.length === 0) return 'Evento'
  const f = sel.reduce((a, b) => (b.createdAt < a.createdAt ? b : a))
  const what = f.tag && f.tag !== 'OTHER' ? SPEND_TAG_INFO[f.tag].label : f.title
  return `${what} ${WEEKDAYS[dayOfWeek(ofEpochDay(f.epochDay)) - 1]}`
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
