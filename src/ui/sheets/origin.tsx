// Hojas de las herramientas tipo Origin (OriginUi.kt): revisar movimientos nuevos, reglas, dividir un gasto en
// categorías, y el aviso de "No he podido leer el extracto" (Editing.ImportFailed de MainScreen.kt).
import { useMemo, useState, type ReactNode } from 'react'
import { Switch, parseAmount, useMoney } from '../components'
import { Icon } from '../icons'
import { useNav, type SheetRoute } from '../nav'
import { db, useDB, useSettings } from '../../data/store'
import type { Expense } from '../../data/models'
import { MONTHS_SHORT, ofEpochDay } from '../../data/dates'
import {
  Merchants, ReviewQueue, SPEND_TAG_INFO, SPEND_TAG_VALUES, SpendRules, makeSpendRule, spendTag, spendTagOf,
  type SpendRule, type SpendTag,
} from '../../domain'
import { FormSheet, MerchantLogo, TAG_COLOR, TAG_ICON } from './form'

type R<N extends SheetRoute['name']> = Extract<SheetRoute, { name: N }>
interface P<N extends SheetRoute['name']> { route: R<N>; onClose: () => void }

/** Color de la categoría con transparencia (t.color().copy(alpha)). */
const tint = (t: SpendTag, pct: number) => `color-mix(in srgb, ${TAG_COLOR[t]} ${pct}%, transparent)`

/** Hoja de Origin: título, contenido y la píldora azul abajo (ModalBottomSheet sobre el fondo de la página). */
function OriginSheet({ title, onClose, pill, pillEnabled = true, onPill, children }: {
  title: string; onClose: () => void; pill: string; pillEnabled?: boolean; onPill: () => void; children: ReactNode
}) {
  return (
    <FormSheet title={title} onClose={onClose} primary={null} onSubmit={() => { if (pillEnabled) onPill() }}>
      {children}
      <div className="sh-foot">
        <button type="button" className="sh-pill-wide" disabled={!pillEnabled} onClick={onPill}>{pill}</button>
      </div>
    </FormSheet>
  )
}

/** Fila de categorías para elegir, con su icono y color (TagPicker de OriginUi.kt). */
export function OriginTagPicker({ selected, onPick }: { selected: SpendTag | null; onPick: (t: SpendTag) => void }) {
  return (
    <div className="sh-otags" role="listbox" aria-label="Categoría">
      {SPEND_TAG_VALUES.map((t) => {
        const on = t === selected
        return (
          <button
            key={t}
            type="button"
            role="option"
            aria-selected={on}
            className="sh-otag"
            style={on ? { background: tint(t, 20), borderColor: TAG_COLOR[t] } : undefined}
            onClick={() => onPick(t)}
          >
            <Icon name={TAG_ICON[t]} size={16} style={{ color: TAG_COLOR[t] }} />
            <span>{SPEND_TAG_INFO[t].label}</span>
          </button>
        )
      })}
    </div>
  )
}

// ---------- No he podido leer el extracto ----------

export function ImportFailedSheet({ route, onClose }: P<'importFailed'>) {
  return (
    <FormSheet title="No he podido leer el extracto" onClose={onClose} primary="Entendido" onPrimary={onClose}>
      <div style={{ fontSize: 16, lineHeight: '24px', color: 'var(--ink)', overflowWrap: 'anywhere' }}>{route.reason}</div>
    </FormSheet>
  )
}

// ---------- Revisar movimientos nuevos ----------

export function ReviewSheet({ onClose }: P<'review'>) {
  const nav = useNav()
  const money = useMoney()
  const expenses = useDB((s) => s.expenses)
  const reviewedAt = useSettings().reviewedAt ?? 0
  const items = useMemo(() => ReviewQueue.pending(expenses, reviewedAt).slice(0, 30), [expenses, reviewedAt])
  const [editing, setEditing] = useState<number | null>(null)
  return (
    <OriginSheet title="Por revisar" onClose={onClose} pill="Todo revisado" onPill={() => { db.markAllReviewed(); onClose() }}>
      <div className="sh-text" style={{ fontSize: 14 }}>Toca la categoría para cambiarla. Cuando esté todo bien, márcalo como revisado.</div>
      {items.map((e) => {
        const t = spendTag(e)
        const d = ofEpochDay(e.epochDay)
        return (
          <div key={e.id} className="sh-ocard">
            <button type="button" className="sh-row sh-tap" onClick={() => nav.edit({ name: 'expense', expense: e })}>
              <MerchantLogo note={e.note} tag={t} size={40} />
              <div className="grow">
                <div className="sh-ellipsis" style={{ fontSize: 15, fontWeight: 500 }}>{e.note.trim() || SPEND_TAG_INFO[t].label}</div>
                <div className="sh-text" style={{ fontSize: 12 }}>{d.day} {MONTHS_SHORT[d.month - 1]}</div>
              </div>
              <div className="num" style={{ fontSize: 15, fontWeight: 600, flexShrink: 0 }}>−{money.fmt(e.amount)}</div>
            </button>
            <button
              type="button"
              className="sh-tagchip"
              aria-expanded={editing === e.id}
              style={{ background: tint(t, 15) }}
              onClick={() => setEditing(editing === e.id ? null : e.id)}
            >
              <Icon name={TAG_ICON[t]} size={14} style={{ color: TAG_COLOR[t] }} />
              <span>{SPEND_TAG_INFO[t].label}</span>
            </button>
            {editing === e.id && <OriginTagPicker selected={t} onPick={(n) => { db.bulkTag([e.id], n); setEditing(null) }} />}
          </div>
        )
      })}
    </OriginSheet>
  )
}

// ---------- Reglas ----------

export function RuleFormSheet({ route, onClose }: P<'ruleForm'>) {
  const [text, setText] = useState(() => Merchants.clean(route.text ?? ''))
  const [tag, setTag] = useState<SpendTag | null>(() => (route.tag ? spendTagOf(route.tag) ?? null : null))
  const [hide, setHide] = useState(false)
  const ok = text.trim() !== '' && (tag != null || hide)
  const save = () => { if (!ok) return; db.addRule(makeSpendRule(text.trim(), tag, hide)); onClose() }
  return (
    <OriginSheet title="Crear una regla" onClose={onClose} pill="Guardar regla" pillEnabled={ok} onPill={save}>
      <div className="sh-text" style={{ fontSize: 14 }}>Siempre que la descripción contenga…</div>
      <div className="field">
        <label htmlFor="sh-rule-text">Texto (p. ej. Mercadona)</label>
        <input id="sh-rule-text" value={text} enterKeyHint="done" autoCapitalize="sentences" onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="sh-text" style={{ fontSize: 14 }}>…ponlo en</div>
      <OriginTagPicker selected={tag} onPick={setTag} />
      <div className="sh-plain-switch">
        <Switch checked={hide} onChange={setHide} label="Ocultarlo de mis números" sub="Se ve en la lista pero no cuenta (p. ej. pagos a tu propia tarjeta)" />
      </div>
      <div className="sh-text small">Se aplica a lo que ya tienes apuntado y a lo que entre a partir de ahora.</div>
    </OriginSheet>
  )
}

/** "→ Supermercado · oculto". */
function ruleLine(r: SpendRule): string {
  return [r.tag ? `→ ${SPEND_TAG_INFO[r.tag].label}` : null, r.hide ? 'oculto' : null].filter(Boolean).join(' · ')
}

export function RulesSheet({ onClose }: P<'rules'>) {
  const nav = useNav()
  const raw = useSettings().rulesRaw ?? ''
  const rules = useMemo(() => SpendRules.parse(raw), [raw])
  return (
    <OriginSheet title="Tus reglas" onClose={onClose} pill="Nueva regla" onPill={() => nav.edit({ name: 'ruleForm', text: '' })}>
      {rules.length === 0 && (
        <div className="sh-text" style={{ fontSize: 14 }}>Aún no tienes reglas. Créalas aquí o desde un gasto ("Crear regla").</div>
      )}
      {rules.map((r, i) => (
        <div key={`${r.contains}-${i}`} className="sh-ocard r16 sh-row" style={{ flexDirection: 'row' }}>
          <div className="grow">
            <div style={{ fontSize: 15, fontWeight: 600, overflowWrap: 'anywhere' }}>“{r.contains}”</div>
            <div className="sh-text small">{ruleLine(r)}</div>
          </div>
          <button type="button" className="sh-x" aria-label="Quitar regla" onClick={() => db.removeRule(r)}>
            <Icon name="close" size={16} />
          </button>
        </div>
      ))}
    </OriginSheet>
  )
}

// ---------- Dividir un gasto en categorías ----------

export function SplitTagsSheet({ route, onClose }: P<'splitTags'>) {
  const expense = useDB((s) => s.expenses.find((x) => x.id === route.expenseId))
  if (!expense) {
    return (
      <FormSheet title="Dividir en categorías" onClose={onClose} primary="Cerrar" onPrimary={onClose}>
        <div className="sh-text">Ese gasto ya no está.</div>
      </FormSheet>
    )
  }
  return <SplitTagsForm e={expense} onClose={onClose} />
}

function SplitTagsForm({ e, onClose }: { e: Expense; onClose: () => void }) {
  const money = useMoney()
  const [tags, setTags] = useState<SpendTag[]>(() => [spendTag(e), 'OTHER'])
  const [amounts, setAmounts] = useState<string[]>(['', ''])
  const [picking, setPicking] = useState(-1)
  const parsed = amounts.map((a) => parseAmount(a) ?? 0)
  const rest = parsed.slice(1)
  const first = e.amount - rest.reduce((s, v) => s + v, 0)
  const ok = first > 0 && rest.every((v) => v > 0)
  const save = () => {
    if (!ok) return
    db.splitByTag(e, [[tags[0], first], ...tags.slice(1).map((t, i) => [t, rest[i]] as [SpendTag, number])])
    onClose()
  }
  return (
    <OriginSheet title="Dividir en categorías" onClose={onClose} pill="Dividir" pillEnabled={ok} onPill={save}>
      <div className="sh-text" style={{ fontSize: 14 }}>{e.note.trim() || 'Gasto'} · {money.fmt(e.amount)}. La primera parte se lleva lo que quede.</div>
      {tags.map((t, i) => (
        <div key={i} className="sh-ocard r16">
          <div className="sh-row">
            <button type="button" className="grow sh-row sh-tap" style={{ gap: 8, minHeight: 40 }} aria-expanded={picking === i} onClick={() => setPicking(picking === i ? -1 : i)}>
              <Icon name={TAG_ICON[t]} size={20} style={{ color: TAG_COLOR[t], flexShrink: 0 }} />
              <span className="sh-ellipsis" style={{ fontSize: 15, fontWeight: 500 }}>{SPEND_TAG_INFO[t].label}</span>
              <Icon name={picking === i ? 'chevronUp' : 'chevronDown'} size={16} style={{ color: 'var(--muted)', flexShrink: 0 }} />
            </button>
            {i === 0 ? (
              <div className="num" style={{ fontSize: 15, fontWeight: 600, flexShrink: 0, color: first < 0 ? 'var(--loss)' : 'var(--ink)' }}>{money.fmt(Math.max(0, first))}</div>
            ) : (
              <input
                className="sh-part-amt num"
                inputMode="decimal"
                placeholder="0,00"
                aria-label={`Importe de ${SPEND_TAG_INFO[t].label}`}
                value={amounts[i]}
                onChange={(ev) => { const v = ev.target.value.replace(/[^0-9.,]/g, ''); setAmounts((a) => a.map((x, j) => (j === i ? v : x))) }}
              />
            )}
          </div>
          {picking === i && <OriginTagPicker selected={t} onPick={(n) => { setTags((a) => a.map((x, j) => (j === i ? n : x))); setPicking(-1) }} />}
        </div>
      ))}
      <button type="button" className="sh-pill-text" onClick={() => { setTags((a) => [...a, 'OTHER']); setAmounts((a) => [...a, '']) }}>+ Añadir otra parte</button>
    </OriginSheet>
  )
}
