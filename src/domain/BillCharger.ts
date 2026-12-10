// Port de la parte pura de payments/BillCharger.kt y de PaymentRecorder (PaymentListenerService.kt):
// cobro automático de recibos y suscripciones, y reglas para no apuntar dos veces lo mismo.
// El almacén (store.ts) guarda el resultado: db.chargeDueBills(), db.saveBill(bill, payNow), db.recordRefund().
import type { Expense, Income, IncomeSource, RecurringBill } from '../data/models'
import type { LocalDate } from '../data/dates'
import { atDay, ep, isAfter, minusD, ymLen, ymOfDate } from './kt'
import { BillReminders } from './BillReminders'
import type { FinanceData } from './Insights'
import type { DetectedPayment } from './PaymentParser'
import type { LimitAlert } from './Alerts'
import { Merchants } from './Merchants'
import { SPEND_TAG_INFO } from './Spend'
import type { SpendTag } from './Spend'
import { ymEq, ymOfDay } from './kt'

/** Un gasto a apuntar (sin id): lo que FinanceDao.saveExpense recibe. */
export type NewExpense = Pick<Expense, 'categoryId' | 'amount' | 'note' | 'epochDay' | 'accountId' | 'billId' | 'tag'>

function chargeOf(b: RecurringBill, day: number): NewExpense {
  return {
    categoryId: b.categoryId, amount: b.amount, note: b.name, epochDay: day, accountId: b.accountId,
    billId: b.id, tag: BillReminders.isSubscription(b) ? 'SUBSCRIPTIONS' : '',
  }
}

/**
 * Descuenta solos los gastos fijos (suscripciones, recibos…) el día que se cobran, de la cuenta que elegiste.
 * Los cobros de antes de apuntar el recibo no se tocan: tu saldo ya los incluía. Si el banco avisa del mismo
 * cargo, no se apunta dos veces (PaymentRecorder.billAlreadyCharged).
 */
export const BillCharger = {
  /** Clave de "primer día visto" de un recibo en Settings.billSeen. */
  seenKey: (billId: number) => `seen-${billId}`,

  /**
   * Qué cobros tocan hoy. `seen` = Settings.billSeen; devuelve los gastos a guardar y el `seen` actualizado
   * (el día en que la app vio cada recibo por primera vez: desde ese día se cobra solo).
   */
  chargeDue(d: FinanceData, bills: RecurringBill[], today: LocalDate, seen: Record<string, number>): { charges: NewExpense[]; seen: Record<string, number> } {
    const next = { ...seen }
    const charges: NewExpense[] = []
    const t0 = ep(today)
    for (const b of bills.filter((x) => x.accountId != null)) {
      // Las pruebas gratis no se cobran hasta que acaban.
      if (b.trialEnds != null && b.trialEnds >= t0) continue
      const m = ymOfDate(today)
      if (b.yearly && b.month !== m.month) continue
      const due = atDay(m, Math.min(b.day, ymLen(m)))
      if (isAfter(due, today)) continue
      const key = BillCharger.seenKey(b.id)
      if (next[key] == null) next[key] = t0
      if (ep(due) < next[key]) continue
      if (BillReminders.paidIn(d, b, m)) continue
      charges.push(chargeOf(b, ep(due)))
    }
    return { charges, seen: next }
  },

  /** Con "ya me lo han cobrado este mes": el cargo de este mes, con el día del cobro (o hoy si aún no ha llegado). */
  chargeNow(b: RecurringBill, today: LocalDate): NewExpense {
    const m = ymOfDate(today)
    const day = atDay(m, Math.min(b.day, ymLen(m)))
    return chargeOf(b, isAfter(day, today) ? ep(today) : ep(day))
  },
}

/** Reglas de PaymentRecorder (Android) para apuntar avisos de pago sin duplicar. */
export const PaymentRecorder = {
  /** Nota del ingreso de una devolución: "Devolución · Amazon". */
  refundNote(r: DetectedPayment): string { return 'Devolución' + (r.merchant != null ? ` · ${r.merchant}` : '') },

  /** La misma devolución ya apuntada en los últimos 10 minutos. */
  refundDuplicate(incomes: Income[], r: DetectedPayment, now: number): boolean {
    const note = PaymentRecorder.refundNote(r)
    return incomes.some((i) => Math.abs(i.amount - r.amount) < 0.005 && i.note === note && now - i.createdAt < 10 * 60_000)
  },

  /**
   * Aviso de gasto grande (umbral de Ajustes, Settings.largeAlert; 0 = no avisar), tras apuntar un pago.
   * `fmtMoney` = importe con moneda como NumberFormat es-ES ("1.234,56 €"). En Android sale como notificación (y va a la bandeja).
   */
  largeAlert(largeAlert: number, amount: number, note: string, tag: SpendTag, now: number, fmtMoney: (v: number) => string): LimitAlert | null {
    if (!(largeAlert > 0) || amount < largeAlert) return null
    return {
      key: `large-${now}`, title: `Gasto grande: ${fmtMoney(amount)}`,
      text: `${Merchants.clean(note)} · apuntado en ${SPEND_TAG_INFO[tag].label}. Si no lo reconoces, revísalo.`, severe: true,
    }
  },

  /**
   * Nómina de YouTube (recordYouTube): con la fuente de YouTube, si ya hay un cobro suyo este mes no se apunta otra vez.
   * Devuelve el ingreso a guardar (sin id) o null.
   */
  youTubeIncome(source: IncomeSource | null, incomes: Income[], amount: number, todayEpoch: number, cardAccountId: number | null, now: number):
    Omit<Income, 'id'> | null {
    const month = ymOfDay(todayEpoch)
    if (source != null && incomes.some((i) => i.sourceId === source.id && ymEq(ymOfDay(i.epochDay), month))) return null
    return { sourceId: source?.id ?? null, amount, note: source?.name ?? 'YouTube', epochDay: todayEpoch, accountId: source?.accountId ?? cardAccountId, createdAt: now }
  },

  /** Si es el cargo de un recibo que la app ya descontó sola (mismo importe, últimos 3 días), no se apunta otra vez. */
  billAlreadyCharged(expenses: Expense[], amount: number, today: LocalDate): boolean {
    const since = ep(minusD(today, 3))
    return expenses.some((e) => e.billId != null && e.epochDay >= since && Math.abs(e.amount - amount) <= Math.max(0.05, e.amount * 0.1))
  },
}
