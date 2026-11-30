// Port de la parte pura de payments/BillCharger.kt y de PaymentRecorder (PaymentListenerService.kt):
// cobro automático de recibos y suscripciones, y reglas para no apuntar dos veces lo mismo.
// El almacén (store.ts) guarda el resultado: db.chargeDueBills(), db.saveBill(bill, payNow), db.recordRefund().
import type { Expense, Income, RecurringBill } from '../data/models'
import type { LocalDate } from '../data/dates'
import { atDay, ep, isAfter, minusD, ymLen, ymOfDate } from './kt'
import { BillReminders } from './BillReminders'
import type { FinanceData } from './Insights'
import type { DetectedPayment } from './PaymentParser'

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

  /** Si es el cargo de un recibo que la app ya descontó sola (mismo importe, últimos 3 días), no se apunta otra vez. */
  billAlreadyCharged(expenses: Expense[], amount: number, today: LocalDate): boolean {
    const since = ep(minusD(today, 3))
    return expenses.some((e) => e.billId != null && e.epochDay >= since && Math.abs(e.amount - amount) <= Math.max(0.05, e.amount * 0.1))
  },
}
