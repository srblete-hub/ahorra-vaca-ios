// Almacén de la app: equivale a la base de datos Room + Prefs de Android.
// Todo se guarda en el móvil: en el iPhone, en un archivo propio de la app (native/storage.ts) y además en
// localStorage como respaldo; en la web, solo en localStorage. Nada sale del dispositivo salvo precios y noticias.
import { useSyncExternalStore } from 'react'
import type {
  Account, Category, CryptoHolding, Expense, Income, IncomeSource, NetWorthSnapshot, RecurringBill, Settings, Split,
  StockHolding, Transfer,
} from './models'
import { DEFAULT_SETTINGS } from './models'
import { today as todayDate, todayEpoch } from './dates'
import { ep, fixed } from '../domain/kt'
import { makeTrip, Trip, tripCovers, Trips } from '../domain/Extras'
import type { Challenge } from '../domain/Extras'
import { Events } from '../domain/Extras'
import type { EventPart } from '../domain/Extras'
import { BillCharger, PaymentRecorder } from '../domain/BillCharger'
import { makeFinanceData, OthersMoney } from '../domain/Insights'
import type { FinanceData } from '../domain/Insights'
import { MovesExport } from '../domain/Statement'
import type { StatementRow } from '../domain/Statement'
import { Classifier, SPEND_TAG_INFO, spendTag, spendTagOf } from '../domain/Spend'
import type { SpendTag } from '../domain/Spend'
import { Merchants } from '../domain/Merchants'
import type { DetectedPayment } from '../domain/PaymentParser'
import { NATIVE_STORAGE, nativeLoad, nativeSave } from '../native/storage'

export interface DB {
  accounts: Account[]
  categories: Category[]
  incomeSources: IncomeSource[]
  incomes: Income[]
  expenses: Expense[]
  splits: Split[]
  bills: RecurringBill[]
  transfers: Transfer[]
  snapshots: NetWorthSnapshot[]
  crypto: CryptoHolding[]
  stocks: StockHolding[]
  settings: Settings
  nextId: number
}

const KEY = 'ahorra-vaca:v1'

/** Reparto 50/30/20 de partida; se puede cambiar desde Movimientos. */
function seed(): DB {
  return {
    accounts: [],
    categories: [
      { id: 1, name: 'Necesidades', percent: 50, isSavings: false, locked: false },
      { id: 2, name: 'Ocio y caprichos', percent: 30, isSavings: false, locked: false },
      { id: 3, name: 'Ahorro', percent: 20, isSavings: true, locked: false },
    ],
    incomeSources: [], incomes: [], expenses: [], splits: [], bills: [], transfers: [], snapshots: [], crypto: [], stocks: [],
    settings: { ...DEFAULT_SETTINGS },
    nextId: 100,
  }
}

function parseDB(raw: string | null): DB | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<DB>
    if (!parsed || typeof parsed !== 'object') return null
    return { ...seed(), ...parsed, settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) } }
  } catch {
    return null
  }
}

function load(): DB {
  let raw: string | null = null
  try { raw = localStorage.getItem(KEY) } catch { /* modo privado */ }
  return parseDB(raw) ?? seed()
}

let state: DB = load()
syncTrips(state)

/** Trips.all (domain/Extras) sigue a Settings.tripsRaw, como hace Prefs en Android. */
function syncTrips(s: DB) { Trips.all = Trip.parseAll(s.settings.tripsRaw) }
const listeners = new Set<() => void>()
let saveTimer: number | undefined

function writeNow() {
  window.clearTimeout(saveTimer)
  saveTimer = undefined
  const json = JSON.stringify(state)
  try { localStorage.setItem(KEY, json) } catch { /* sin espacio o modo privado */ }
  void nativeSave(json)
}
function persist() {
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(writeNow, 50)
}
// Al salir de la app (pasar a segundo plano) se guarda ya, sin esperar.
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && saveTimer !== undefined) writeNow() })
}

/**
 * En el iPhone, antes de pintar la app: carga el archivo nativo. Si aún no existe (primera vez con esta versión),
 * se crea con lo que hubiera en localStorage, así nadie pierde sus datos al actualizar.
 */
export async function hydrateNative(): Promise<'native' | 'migrated' | 'web'> {
  if (!NATIVE_STORAGE) return 'web'
  const fromFile = parseDB(await nativeLoad())
  if (fromFile) {
    state = fromFile
    syncTrips(state)
    try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* nada */ }
    listeners.forEach((l) => l())
    return 'native'
  }
  await nativeSave(JSON.stringify(state))
  return 'migrated'
}

export function getState(): DB { return state }
export function setState(next: DB) {
  if (next.settings.tripsRaw !== state.settings.tripsRaw) syncTrips(next)
  state = next
  persist()
  listeners.forEach((l) => l())
}
export function update(fn: (s: DB) => DB) { setState(fn(state)) }
export function subscribe(l: () => void) { listeners.add(l); return () => listeners.delete(l) }

/** Lee una parte del estado y vuelve a pintar cuando cambia. El selector debe devolver algo estable (no objetos nuevos). */
export function useDB<T>(selector: (s: DB) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state))
}
export function useSettings(): Settings { return useDB((s) => s.settings) }

/** Exportar / importar copia de seguridad. */
export function exportJson(): string { return JSON.stringify(state, null, 2) }
export function importJson(text: string) {
  const parsed = JSON.parse(text) as Partial<DB>
  if (!parsed || !Array.isArray(parsed.accounts)) throw new Error('No es una copia de Ahorra, vaca')
  setState({ ...seed(), ...parsed, settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) } })
}
export function resetAll() { setState(seed()) }

// ---------- Ayudas internas ----------

function newId(s: DB): [number, DB] { return [s.nextId, { ...s, nextId: s.nextId + 1 }] }
function upsert<T>(list: T[], item: T, same: (a: T) => boolean): T[] {
  return list.some(same) ? list.map((x) => (same(x) ? item : x)) : [...list, item]
}
function adjust(accounts: Account[], accountId: number | null | undefined, delta: number): Account[] {
  if (accountId == null || !delta) return accounts
  return accounts.map((a) => (a.id === accountId ? { ...a, balance: Math.round((a.balance + delta) * 100) / 100 } : a))
}

// ---------- Mensajes cortos (snackbar) ----------
type Toast = { id: number; text: string }
let toasts: Toast[] = []
const toastListeners = new Set<() => void>()
export function toast(text: string) {
  const t = { id: Date.now() + Math.random(), text }
  toasts = [...toasts, t]
  toastListeners.forEach((l) => l())
  window.setTimeout(() => { toasts = toasts.filter((x) => x.id !== t.id); toastListeners.forEach((l) => l()) }, Math.min(8000, Math.max(3200, text.length * 60)))
}
export function useToasts(): Toast[] {
  return useSyncExternalStore((l) => { toastListeners.add(l); return () => toastListeners.delete(l) }, () => toasts)
}

// ---------- Acciones (mismas reglas que FinanceDao / FinanceViewModel) ----------

type New<T extends { id: number }> = Omit<T, 'id'> & { id?: number }

export const db = {
  // Ajustes
  setSettings(patch: Partial<Settings>) { update((s) => ({ ...s, settings: { ...s.settings, ...patch } })) },
  /** Con cuántos días de antelación avisar de cada cobro (0 = no avisar). */
  setBillRemindDays(v: number) { db.setSettings({ billRemindDays: v }) },
  setNightSummary(v: boolean) { db.setSettings({ nightSummary: v }) },
  /** Un aviso abajo en la pantalla (vm.say). */
  say(text: string) { toast(text) },

  // Cuentas
  saveAccount(a: New<Account>): number {
    let id = a.id ?? 0
    update((s0) => {
      let s = s0
      if (!id) [id, s] = newId(s)
      const start = a.autoInterest && a.interestRate > 0 && !a.interestFromMonth
      const now = new Date()
      const acc: Account = { ...(a as Account), id, interestFromMonth: start ? now.getFullYear() * 12 + now.getMonth() : a.interestFromMonth }
      return { ...s, accounts: upsert(s.accounts, acc, (x) => x.id === id) }
    })
    return id
  },
  deleteAccount(id: number) { update((s) => ({ ...s, accounts: s.accounts.filter((a) => a.id !== id) })) },
  /** Cambia el saldo a mano (para cuadrarlo con lo que dice el banco). */
  setBalance(id: number, balance: number) {
    update((s) => ({ ...s, accounts: s.accounts.map((a) => (a.id === id ? { ...a, balance } : a)) }))
  },

  // Categorías (reparto)
  /** Guarda el reparto completo; las categorías que ya no están se borran junto con sus gastos. */
  saveCategories(edited: New<Category>[]) {
    update((s0) => {
      let s = s0
      const list: Category[] = edited.map((c) => {
        if (c.id) return c as Category
        let id: number;[id, s] = newId(s)
        return { ...(c as Category), id }
      })
      const kept = new Set(list.map((c) => c.id))
      const removed = s.categories.filter((c) => !kept.has(c.id)).map((c) => c.id)
      let accounts = s.accounts
      const expenses = s.expenses.filter((e) => {
        if (removed.includes(e.categoryId)) { accounts = adjust(accounts, e.accountId, e.amount); return false }
        return true
      })
      return { ...s, categories: list, expenses, accounts }
    })
  },

  // Gastos
  /** Guarda el gasto y mueve el saldo: devuelve el importe antiguo a su cuenta y descuenta el nuevo. */
  saveExpense(e: Partial<Expense> & Pick<Expense, 'categoryId' | 'amount' | 'epochDay'>): number {
    let id = e.id ?? 0
    update((s0) => {
      let s = s0
      const old = id ? s.expenses.find((x) => x.id === id) : undefined
      if (!id) [id, s] = newId(s)
      const exp: Expense = {
        note: '', accountId: null, fromCard: false, sourceApp: '', createdAt: Date.now(), billId: null, tag: '', rawText: '',
        ...e, id,
      } as Expense
      let accounts = s.accounts
      if (old) accounts = adjust(accounts, old.accountId, old.amount)
      accounts = adjust(accounts, exp.accountId, -exp.amount)
      return { ...s, accounts, expenses: upsert(s.expenses, exp, (x) => x.id === id) }
    })
    return id
  },
  /** Borra el gasto y devuelve el dinero a la cuenta de la que salió. */
  deleteExpense(id: number) {
    update((s) => {
      const e = s.expenses.find((x) => x.id === id)
      if (!e) return s
      return {
        ...s,
        accounts: adjust(s.accounts, e.accountId, e.amount),
        expenses: s.expenses.filter((x) => x.id !== id),
        splits: s.splits.filter((x) => x.expenseId !== id),
        settings: { ...s.settings, refundIds: s.settings.refundIds.filter((r) => r !== id) },
      }
    })
  },

  // Ingresos
  saveIncomeSource(src: New<IncomeSource>): number {
    let id = src.id ?? 0
    update((s0) => {
      let s = s0
      if (!id) [id, s] = newId(s)
      return { ...s, incomeSources: upsert(s.incomeSources, { ...(src as IncomeSource), id }, (x) => x.id === id) }
    })
    return id
  },
  deleteIncomeSource(id: number) { update((s) => ({ ...s, incomeSources: s.incomeSources.filter((x) => x.id !== id) })) },
  /** Guarda el cobro y lo suma a su cuenta (devolviendo antes el importe antiguo si se edita). */
  saveIncome(inc: Partial<Income> & Pick<Income, 'amount' | 'epochDay'>): number {
    let id = inc.id ?? 0
    update((s0) => {
      let s = s0
      const old = id ? s.incomes.find((x) => x.id === id) : undefined
      if (!id) [id, s] = newId(s)
      const item: Income = { sourceId: null, note: '', accountId: null, createdAt: Date.now(), ...inc, id } as Income
      let accounts = s.accounts
      if (old) accounts = adjust(accounts, old.accountId, -old.amount)
      accounts = adjust(accounts, item.accountId, item.amount)
      return { ...s, accounts, incomes: upsert(s.incomes, item, (x) => x.id === id) }
    })
    return id
  },
  /** Apunta un cobro sin tocar el saldo (p. ej. la nómina ya incluida en el saldo puesto a mano). */
  upsertIncomeRaw(inc: Partial<Income> & Pick<Income, 'amount' | 'epochDay'>) {
    update((s0) => {
      let s = s0
      let id = inc.id ?? 0
      if (!id) [id, s] = newId(s)
      const item: Income = { sourceId: null, note: '', accountId: null, createdAt: Date.now(), ...inc, id } as Income
      return { ...s, incomes: upsert(s.incomes, item, (x) => x.id === id) }
    })
  },
  deleteIncome(id: number) {
    update((s) => {
      const i = s.incomes.find((x) => x.id === id)
      if (!i) return s
      return { ...s, accounts: adjust(s.accounts, i.accountId, -i.amount), incomes: s.incomes.filter((x) => x.id !== id) }
    })
  },

  // Gastos fijos
  /**
   * Guarda un gasto fijo. Si es nuevo, los cobros desde hoy se descuentan solos (cobro automático); con `payNow`,
   * el de este mes (que ya te han cobrado) se descuenta ahora de su cuenta.
   */
  saveBill(b: New<RecurringBill>, payNow = false): number {
    let id = b.id ?? 0
    const isNew = !id
    let saved: RecurringBill | undefined
    update((s0) => {
      let s = s0
      if (!id) [id, s] = newId(s)
      saved = { remind: true, trialEnds: null, ...(b as RecurringBill), id }
      const settings = isNew ? { ...s.settings, billSeen: { ...s.settings.billSeen, [BillCharger.seenKey(id)]: todayEpoch() } } : s.settings
      return { ...s, settings, bills: upsert(s.bills, saved, (x) => x.id === id) }
    })
    if (payNow && saved) {
      db.saveExpense(BillCharger.chargeNow(saved, todayDate()))
      toast(`Descontado: ${saved.name}`)
    }
    return id
  },
  /** Suscripciones y recibos cuyo día de cobro ha llegado: se descuentan solos de su cuenta (BillCharger). Devuelve cuántos. */
  chargeDueBills(today = todayDate()): number {
    const s = getState()
    const bills = s.bills.filter((b) => b.accountId != null)
    if (bills.length === 0) return 0
    const { charges, seen } = BillCharger.chargeDue(financeDataOf(s, today), bills, today, s.settings.billSeen ?? {})
    if (JSON.stringify(seen) !== JSON.stringify(s.settings.billSeen ?? {})) db.setSettings({ billSeen: seen })
    for (const c of charges) db.saveExpense(c)
    return charges.length
  },
  deleteBill(id: number) { update((s) => ({ ...s, bills: s.bills.filter((x) => x.id !== id) })) },
  /** Apunta el pago de este mes de un gasto fijo (y lo descuenta de su cuenta). */
  payBill(bill: RecurringBill) {
    db.saveExpense({ categoryId: bill.categoryId, amount: bill.amount, note: bill.name, epochDay: todayEpoch(), accountId: bill.accountId, billId: bill.id })
  },

  /**
   * Junta varios gastos en uno ("Cine jueves"): suma los importes, guarda el detalle en el texto y borra los sueltos.
   * El dinero que sale de cada cuenta no cambia, porque cada cuenta conserva lo suyo si eran de cuentas distintas.
   */
  mergeExpenses(ids: number[], name: string) {
    const all = getState().expenses.filter((e) => ids.includes(e.id)).sort((a, b) => a.createdAt - b.createdAt)
    if (all.length < 2) return
    // Si vienen de cuentas distintas, se junta por cuenta para no descuadrar saldos.
    const groups = new Map<number | null, Expense[]>()
    for (const e of all) { const l = groups.get(e.accountId); if (l) l.push(e); else groups.set(e.accountId, [e]) }
    groups.forEach((group) => {
      if (group.length < 2) return
      const base = group[0]
      // Si alguno ya era un evento, se juntan sus pagos de dentro (no eventos dentro de eventos).
      const parts: EventPart[] = group.flatMap((e) => Events.parse(e.rawText) ??
        [{ note: Merchants.clean(e.note).trim() === '' ? 'Pago' : Merchants.clean(e.note), amount: e.amount, tag: spendTag(e), createdAt: e.createdAt }])
      for (const e of group) db.deleteExpense(e.id)
      const { id: _old, ...rest } = base
      void _old
      db.saveExpense({ ...rest, amount: group.reduce((a, e) => a + e.amount, 0), note: name, rawText: Events.encode(parts), fromCard: false, billId: null })
    })
    toast(`Juntado en "${name}"`)
  },
  /** Deshace un evento: vuelven los pagos sueltos, en la misma cuenta y el mismo día. */
  splitEvent(e: Expense) {
    const parts = Events.parse(e.rawText)
    if (!parts) return
    const cats = getState().categories
    db.deleteExpense(e.id)
    for (const p of parts) {
      const tag = spendTagOf(p.tag)
      const cat = (tag != null ? Classifier.bucketFor(tag, cats) : null) ?? e.categoryId
      const { id: _old, ...rest } = e
      void _old
      db.saveExpense({ ...rest, amount: p.amount, note: p.note, tag: p.tag, rawText: '', categoryId: cat, createdAt: p.createdAt > 0 ? p.createdAt : e.createdAt })
    }
    toast(`Separado en ${parts.length} pagos`)
  },
  /** Lo que pasaste a Revolut: dices en qué se gastó y queda con su tipo ("Revolut · Ocio"). */
  assignRevolut(e: Expense, tag: SpendTag) {
    const cat = Classifier.bucketFor(tag, getState().categories) ?? e.categoryId
    db.saveExpense({ ...e, tag, note: `Revolut · ${SPEND_TAG_INFO[tag].label}`, categoryId: cat })
  },
  /**
   * Añade las líneas del extracto que faltaban. No cambia el saldo de la cuenta: el banco ya las cobró
   * (y el saldo que tienes puesto ya las incluye). Devuelve cuántas se añadieron.
   */
  importStatement(rows: StatementRow[], accountId: number | null): number {
    const cats = getState().categories
    const history = getState().expenses
    let n = 0
    update((s0) => {
      let s = s0
      for (const r of rows) {
        const cleaned = Merchants.clean(r.concept)
        const note = cleaned.trim() === '' ? r.concept : cleaned
        let id: number
        if (r.amount < 0) {
          const tag = Classifier.classify(note, history)
          const cat = Classifier.bucketFor(tag, cats) ?? cats.find((c) => !c.isSavings)?.id
          if (cat == null) continue
          ;[id, s] = newId(s)
          const e: Expense = {
            id, categoryId: cat, amount: -r.amount, note, epochDay: ep(r.date), accountId, fromCard: false, sourceApp: 'Extracto',
            createdAt: Date.now(), billId: null, tag, rawText: r.concept.slice(0, 300),
          }
          s = { ...s, expenses: [...s.expenses, e] }
        } else {
          ;[id, s] = newId(s)
          const i: Income = { id, sourceId: null, amount: r.amount, note, epochDay: ep(r.date), accountId, createdAt: Date.now() }
          s = { ...s, incomes: [...s.incomes, i] }
        }
        n++
      }
      return s
    })
    toast(`Añadidos ${n} movimientos del extracto`)
    return n
  },
  /** Todos tus gastos e ingresos en un CSV para abrir con Excel (el texto; la pantalla lo descarga o comparte como "movimientos-ahorra-vaca.csv"). */
  exportCsv(): string {
    const s = getState()
    return MovesExport.csv(s.expenses, s.incomes, (id) => s.accounts.find((a) => a.id === id)?.name ?? '')
  },
  /** Devolución leída de un aviso del banco: ingreso en la cuenta de la tarjeta ("Devolución · Amazon"), sin repetir el mismo aviso. */
  recordRefund(r: DetectedPayment, accountId: number | null = null, now = Date.now()): boolean {
    const s = getState()
    if (r.currency.toUpperCase() !== s.settings.currency.toUpperCase()) return false
    if (PaymentRecorder.refundDuplicate(s.incomes, r, now)) return false
    const acc = accountId != null && s.accounts.some((a) => a.id === accountId) ? accountId : null
    db.saveIncome({ sourceId: null, amount: r.amount, note: PaymentRecorder.refundNote(r), epochDay: todayEpoch(), accountId: acc, createdAt: now })
    return true
  },

  // Retos, hucha de redondeo y viajes (Extras)
  startChallenge(id: string) { db.setSettings({ challengeRaw: `${id}|${todayEpoch()}` }) },
  dropChallenge() { db.setSettings({ challengeRaw: '' }) },
  completeChallenge(c: Challenge) {
    const prev = getState().settings.challengesDone
    db.setSettings({ challengesDone: [prev.trim() !== '' ? prev : null, `${c.id}|${todayEpoch()}`].filter((x) => x != null).join(';'), challengeRaw: '' })
    toast(`¡Reto cumplido! La vaca te da ${c.litres} ${c.litres === 1 ? 'litro' : 'litros'} de leche`)
  },
  skipRoundUp(week: number) { db.setSettings({ roundUpWeek: week }) },
  moveRoundUp(fromId: number, toId: number, amount: number, week: number) {
    db.setSettings({ roundUpWeek: week })
    db.moveMoney(fromId, toId, amount, 'Hucha de redondeo')
  },
  /** Empieza un viaje hoy (sustituye al que esté en marcha). */
  startTrip(name: string, budget: number, days: number) {
    const today = todayEpoch()
    const others = Trip.parseAll(getState().settings.tripsRaw).filter((t) => !tripCovers(t, today))
    db.setSettings({ tripsRaw: Trip.encodeAll([...others, makeTrip(name.trim() === '' ? 'Viaje' : name.trim(), budget, today, today + days - 1)]) })
  },
  /** Termina el viaje hoy: lo gastado hasta ahora sigue contando como viaje. */
  endTrip() {
    const today = todayEpoch()
    db.setSettings({ tripsRaw: Trip.encodeAll(Trip.parseAll(getState().settings.tripsRaw).map((t) => (tripCovers(t, today) ? makeTrip(t.name, t.budget, t.start, today) : t))) })
  },
  /** Apunta un traspaso entre tus cuentas (lo que propone Pepe o la hucha). */
  moveMoney(fromId: number, toId: number, amount: number, note: string) {
    db.saveTransfer({ fromAccountId: fromId, toAccountId: toId, amount, note, epochDay: todayEpoch(), createdAt: Date.now() })
    toast(`Apuntado: ${fixed(amount, 0)} € al ahorro`)
  },

  // Transferencias
  /** Mueve el dinero: resta de una cuenta y suma a la otra. */
  saveTransfer(t: New<Transfer>): number {
    let id = t.id ?? 0
    update((s0) => {
      let s = s0
      const old = id ? s.transfers.find((x) => x.id === id) : undefined
      if (!id) [id, s] = newId(s)
      const item = { note: '', createdAt: Date.now(), ...(t as Partial<Transfer>), id } as Transfer
      let accounts = s.accounts
      if (old) { accounts = adjust(accounts, old.fromAccountId, old.amount); accounts = adjust(accounts, old.toAccountId, -old.amount) }
      accounts = adjust(accounts, item.fromAccountId, -item.amount)
      accounts = adjust(accounts, item.toAccountId, item.amount)
      return { ...s, accounts, transfers: upsert(s.transfers, item, (x) => x.id === id) }
    })
    return id
  },
  deleteTransfer(id: number) {
    update((s) => {
      const t = s.transfers.find((x) => x.id === id)
      if (!t) return s
      let accounts = adjust(s.accounts, t.fromAccountId, t.amount)
      accounts = adjust(accounts, t.toAccountId, -t.amount)
      return { ...s, accounts, transfers: s.transfers.filter((x) => x.id !== id) }
    })
  },
  /** Un gasto que era un traspaso: se quita el gasto (devolviendo el dinero) y se apunta la transferencia. */
  convertToTransfer(expense: Expense, toAccountId: number) {
    if (expense.accountId == null) return
    db.deleteExpense(expense.id)
    db.saveTransfer({ fromAccountId: expense.accountId, toAccountId, amount: expense.amount, note: expense.note || 'Traspaso', epochDay: expense.epochDay, createdAt: Date.now() })
    toast('Convertido en transferencia')
  },

  // Repartos
  saveSplit(sp: Split) { update((s) => ({ ...s, splits: upsert(s.splits, sp, (x) => x.expenseId === sp.expenseId) })) },
  deleteSplit(expenseId: number) { update((s) => ({ ...s, splits: s.splits.filter((x) => x.expenseId !== expenseId) })) },
  setRefund(expenseId: number, pending: boolean) {
    update((s) => {
      const set = new Set(s.settings.refundIds)
      if (pending) set.add(expenseId); else set.delete(expenseId)
      return { ...s, settings: { ...s.settings, refundIds: [...set] } }
    })
  },

  // Patrimonio diario
  recordNetWorth(total: number) {
    const day = todayEpoch()
    update((s) => {
      const rounded = Math.round(total * 100) / 100
      const cur = s.snapshots.find((x) => x.epochDay === day)
      if (cur && cur.total === rounded) return s
      const list = upsert(s.snapshots, { epochDay: day, total: rounded }, (x) => x.epochDay === day).sort((a, b) => a.epochDay - b.epochDay)
      return { ...s, snapshots: list }
    })
  },

  // Inversiones
  saveCrypto(h: New<CryptoHolding>): number {
    let id = h.id ?? 0
    update((s0) => {
      let s = s0
      if (!id) [id, s] = newId(s)
      return { ...s, crypto: upsert(s.crypto, { price: 0, updatedAt: 0, ...(h as Partial<CryptoHolding>), id } as CryptoHolding, (x) => x.id === id) }
    })
    return id
  },
  deleteCrypto(id: number) { update((s) => ({ ...s, crypto: s.crypto.filter((x) => x.id !== id) })) },
  saveStock(h: New<StockHolding>): number {
    let id = h.id ?? 0
    update((s0) => {
      let s = s0
      if (!id) [id, s] = newId(s)
      return { ...s, stocks: upsert(s.stocks, { price: 0, updatedAt: 0, ...(h as Partial<StockHolding>), id } as StockHolding, (x) => x.id === id) }
    })
    return id
  },
  deleteStock(id: number) { update((s) => ({ ...s, stocks: s.stocks.filter((x) => x.id !== id) })) },
  setCryptoPrices(prices: Record<string, number>) {
    const now = Date.now()
    update((s) => ({ ...s, crypto: s.crypto.map((h) => (prices[h.coinId] != null ? { ...h, price: prices[h.coinId], updatedAt: now } : h)) }))
  },
  setStockPrice(ticker: string, price: number) {
    const now = Date.now()
    update((s) => ({ ...s, stocks: s.stocks.map((h) => (h.ticker === ticker ? { ...h, price, updatedAt: now } : h)) }))
  },
  setDayChanges(map: Record<string, number>) {
    update((s) => ({ ...s, settings: { ...s.settings, dayChanges: { ...s.settings.dayChanges, ...map } } }))
  },
}

/** Tareas al abrir la app (intereses del mes y nómina ya cobrada), como el init del ViewModel. */
export function startupTasks() {
  applyMonthlyInterest()
  markPaidSalary()
  // Suscripciones y recibos cuyo día de cobro ha llegado: se descuentan solos.
  try { db.chargeDueBills() } catch { /* como runCatching */ }
}

/** Los datos de la app como FinanceData (BackgroundData.load en Android): sin el dinero de otros. */
export function financeDataOf(s: DB, today = todayDate()): FinanceData {
  return makeFinanceData({
    today, accounts: s.accounts, crypto: s.crypto, stocks: s.stocks, categories: s.categories,
    expenses: OthersMoney.mine(s.expenses), incomes: OthersMoney.mineIncomes(s.incomes), sources: s.incomeSources, bills: s.bills,
    snapshots: [], splits: s.splits, planReserve: s.settings.planReserve, othersHeld: OthersMoney.held(s.expenses, s.incomes),
  })
}

/** Interés de un mes con TAE `rate` (%) sobre `balance`. */
export function monthlyInterest(balance: number, rate: number): number {
  if (balance <= 0 || rate <= 0) return 0
  const monthly = Math.pow(1 + rate / 100, 1 / 12) - 1
  return Math.round(balance * monthly * 100) / 100
}

function applyMonthlyInterest() {
  const n = new Date()
  const current = n.getFullYear() * 12 + n.getMonth()
  for (const account of getState().accounts.filter((a) => a.autoInterest && a.interestRate > 0)) {
    let balance = account.balance
    let last = account.interestFromMonth
    if (last === 0) { db.saveAccount({ ...account, interestFromMonth: current }); continue }
    while (last < current) {
      last++
      const interest = monthlyInterest(balance, account.interestRate)
      if (interest <= 0) continue
      const y = Math.floor(last / 12), m = last % 12
      db.upsertIncomeRaw({ sourceId: null, amount: interest, note: `Intereses · ${account.name}`, epochDay: Math.round(Date.UTC(y, m, 1) / 86_400_000), accountId: account.id })
      balance += interest
    }
    update((s) => ({ ...s, accounts: s.accounts.map((a) => (a.id === account.id ? { ...a, balance: Math.round(balance * 100) / 100, interestFromMonth: last } : a)) }))
  }
}

/** Nóminas fijas cuyo día ya ha pasado: se apuntan como cobradas sin sumar al saldo (una vez al mes). */
function markPaidSalary() {
  const n = new Date()
  const idx = n.getFullYear() * 12 + n.getMonth()
  const s = getState()
  if (s.settings.autoPaidMonth === idx) return
  for (const src of s.incomeSources.filter((x) => !x.variable && x.dayFrom <= 5 && x.dayFrom <= n.getDate())) {
    const got = s.incomes.some((i) => {
      if (i.sourceId !== src.id) return false
      const d = new Date(i.epochDay * 86_400_000)
      return d.getUTCFullYear() === n.getFullYear() && d.getUTCMonth() === n.getMonth()
    })
    if (!got) db.upsertIncomeRaw({ sourceId: src.id, amount: src.amount, note: src.name, epochDay: Math.round(Date.UTC(n.getFullYear(), n.getMonth(), src.dayFrom) / 86_400_000), accountId: null })
  }
  db.setSettings({ autoPaidMonth: idx })
}
