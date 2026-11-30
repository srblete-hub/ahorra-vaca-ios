// Port de domain/BillReminders.kt: próximo cobro de cada gasto fijo y avisos (antes del cobro, fin de prueba, poco saldo).
import type { RecurringBill } from '../data/models'
import type { LocalDate, YearMonth } from '../data/dates'
import { atDay, capFirst, date, daysBetween, dow, ep, isBefore, sortedBy, sumOf, weekdayName, ymLen, ymOfDate } from './kt'
import { plusMonths } from '../data/dates'
import { Classifier } from './Spend'
import type { FinanceData } from './Insights'

/** Un aviso del móvil: `key` sirve para no repetirlo. */
export interface Reminder { key: string; title: string; text: string }

/** Una suscripción o recibo con su próximo cobro, para la lista de suscripciones. */
export interface NextCharge {
  bill: RecurringBill
  date: LocalDate
  /** Días desde `today` hasta el cobro. */
  daysFrom(today: LocalDate): number
}
export function makeNextCharge(bill: RecurringBill, date: LocalDate): NextCharge {
  return { bill, date, daysFrom: (today: LocalDate) => daysBetween(today, date) }
}

/** ¿Avisar antes de cada cobro? (columna `remind`, por defecto sí). */
export const billRemind = (b: RecurringBill): boolean => b.remind !== false
/** Día (epochDay) en que acaba la prueba gratis, o null. */
export const billTrialEnds = (b: RecurringBill): number | null => b.trialEnds ?? null

const dateIn = (b: RecurringBill, m: YearMonth): LocalDate => atDay(m, Math.min(b.day, ymLen(m)))

function whenText(days: number, date: LocalDate): string {
  if (days === 0) return 'hoy'
  if (days === 1) return 'mañana'
  return `el ${weekdayName(dow(date))} ${date.day}`
}

/**
 * Cuándo se cobra cada gasto fijo y qué avisos tocan: antes de cada cobro, cuando acaba una prueba
 * gratis y cuando en el banco queda poco para lo que te van a cobrar. Solo reglas.
 */
export const BillReminders = {
  /** ¿Ya está pagado el recibo `b` en el mes `m`? */
  paidIn(d: FinanceData, b: RecurringBill, m: YearMonth): boolean {
    return d.spendingIn(m).some((e) =>
      e.billId === b.id || (b.name.trim() !== '' && e.note.toLowerCase().includes(b.name.toLowerCase()) && Math.abs(e.amount - b.amount) <= b.amount * 0.1))
  },

  /** Próximo cobro: este mes si aún no ha pasado ni está pagado; si no, el siguiente. */
  next(d: FinanceData, b: RecurringBill): LocalDate {
    const today = d.today
    if (b.yearly) {
      const thisYear = dateIn(b, { year: today.year, month: b.month })
      return isBefore(thisYear, today) || BillReminders.paidIn(d, b, ymOfDate(thisYear)) ? dateIn(b, { year: today.year + 1, month: b.month }) : thisYear
    }
    const m = ymOfDate(today)
    const here = dateIn(b, m)
    return isBefore(here, today) || BillReminders.paidIn(d, b, m) ? dateIn(b, plusMonths(m, 1)) : here
  },

  upcoming(d: FinanceData, bills: RecurringBill[] = d.bills): NextCharge[] {
    return sortedBy(bills.map((b) => makeNextCharge(b, BillReminders.next(d, b))), (c) => ep(c.date))
  },

  isSubscription(b: RecurringBill): boolean { return billTrialEnds(b) != null || Classifier.guess(b.name) === 'SUBSCRIPTIONS' },

  /**
   * Avisos que tocan hoy. `daysBefore` = con cuántos días de antelación avisar de un cobro (0 = no avisar).
   * `done` = claves ya avisadas (cada cobro, prueba o aviso de saldo se avisa una sola vez).
   */
  due(d: FinanceData, daysBefore: number, done: Set<string>, fmt: (v: number) => string): Reminder[] {
    const today = d.today
    const t0 = ep(today)
    const out: Reminder[] = []

    // 1. Pruebas gratis que se acaban: lo más urgente, para cancelar a tiempo.
    for (const b of d.bills.filter((x) => billTrialEnds(x) != null)) {
      const end = billTrialEnds(b)!
      const days = end - t0
      const key = `trial-${b.id}-${end}`
      if (days >= 0 && days <= 2 && !done.has(key)) {
        out.push({
          key, title: `Tu prueba de ${b.name} se acaba ${whenText(days, date(end))}`,
          text: `Si no la vas a usar, cancélala antes. Si no, te cobrarán ${fmt(b.amount)} ${b.yearly ? 'al año' : 'al mes'}.`,
        })
      }
    }

    // 2. Cobros que llegan (los que están en prueba gratis no se cobran aún).
    if (daysBefore > 0) {
      const soon = BillReminders.upcoming(d, d.bills.filter((x) => billRemind(x) && (billTrialEnds(x) == null || billTrialEnds(x)! < t0)))
        .filter((c) => { const n = c.daysFrom(today); return n >= 0 && n <= daysBefore && !done.has(`bill-${c.bill.id}-${ep(c.date)}`) })
      if (soon.length === 1) {
        const c = soon[0]
        out.push({
          key: `bill-${c.bill.id}-${ep(c.date)}`,
          title: `${capFirst(whenText(c.daysFrom(today), c.date))} te cobran ${c.bill.name}`,
          text: `${fmt(c.bill.amount)}. ` + (BillReminders.isSubscription(c.bill) ? 'Si ya no la usas, aún estás a tiempo de darte de baja.' : 'Que no te pille sin saldo.'),
        })
      } else if (soon.length > 1) {
        out.push({
          key: soon.map((c) => `bill-${c.bill.id}-${ep(c.date)}`).join(','),
          title: `Te van a cobrar ${soon.length} recibos · ${fmt(sumOf(soon, (c) => c.bill.amount))}`,
          text: soon.map((c) => `${c.bill.name} ${whenText(c.daysFrom(today), c.date)} (${fmt(c.bill.amount)})`).join(' · '),
        })
      }
    }

    // 3. Queda poco en el banco para lo que te cobran en 7 días.
    const bankAccounts = d.accounts.filter((a) => a.type === 'BANK')
    const bank = sumOf(bankAccounts, (a) => a.balance)
    const week = BillReminders.upcoming(d, d.bills.filter((x) => billTrialEnds(x) == null || billTrialEnds(x)! <= t0))
      .filter((c) => { const n = c.daysFrom(today); return n >= 0 && n <= 7 })
    const dueSum = sumOf(week, (c) => c.bill.amount)
    const first = week[0]
    if (first && bankAccounts.length > 0 && bank < dueSum) {
      const key = `low-${ep(first.date)}`
      if (!done.has(key)) {
        out.push({
          key, title: 'Te queda poco en el banco',
          text: `Tienes ${fmt(bank)} y en los próximos 7 días te cobran ${fmt(dueSum)} (${week.map((c) => c.bill.name).join(', ')}). Te faltan ${fmt(dueSum - bank)}.`,
        })
      }
    }
    return out
  },
}

/** Suscripciones típicas en España con su precio orientativo al mes (se puede cambiar al añadirla). */
export interface SubscriptionCatalogItem { name: string; price: number }
export const SubscriptionCatalog: { ITEMS: SubscriptionCatalogItem[] } = {
  ITEMS: [
    { name: 'Netflix', price: 13.99 }, { name: 'Spotify', price: 11.99 }, { name: 'HBO Max', price: 10.99 }, { name: 'Disney+', price: 9.99 },
    { name: 'Amazon Prime', price: 4.99 }, { name: 'YouTube Premium', price: 13.99 }, { name: 'Apple Music', price: 10.99 }, { name: 'iCloud+', price: 0.99 },
    { name: 'Google One', price: 1.99 }, { name: 'ChatGPT Plus', price: 23.00 }, { name: 'DAZN', price: 19.99 }, { name: 'Movistar Plus+', price: 9.99 },
    { name: 'Filmin', price: 8.99 }, { name: 'Crunchyroll', price: 6.99 }, { name: 'Xbox Game Pass', price: 14.99 }, { name: 'PlayStation Plus', price: 8.99 },
    { name: 'Gimnasio', price: 30.00 },
  ],
}
