// Port de domain/Extras.kt: modo viaje, resumen de la noche, retos, hucha de redondeo, comparar meses,
// la pregunta de Revolut y los eventos (varios pagos juntos).
import type { Expense, IncomeSource } from '../data/models'
import type { LocalDate, YearMonth } from '../data/dates'
import { today as todayDate } from '../data/dates'
import {
  clamp, date, daysBetween, distinct, ep, groupBy, isAfter, ktNum, minusD, minusWeeks, monday, plusD, sortedByDesc, sumOf,
  toDoubleOrNull, toLongOrNull, ymEq, ymMinus, ymOfDate,
} from './kt'
import { Classifier, spendTag } from './Spend'
import type { SpendTag } from './Spend'
import { Budgeting } from './Budget'
import type { FinanceData } from './Insights'
import { TodayLeft } from './TodayLeft'
import { BillReminders } from './BillReminders'
import type { Reminder } from './BillReminders'

// ---------- Modo viaje ----------

/** Un viaje: lo que gastes entre `start` y `end` (epochDay) va aparte y no cuenta en la media del día a día. */
export interface Trip {
  name: string
  budget: number
  start: number
  end: number
  /** Días que dura (calculado). */
  days: number
}
export function makeTrip(name: string, budget: number, start: number, end: number): Trip {
  return { name, budget, start, end, days: end - start + 1 }
}
export const tripCovers = (t: Trip, day: number): boolean => day >= t.start && day <= t.end
export const tripIsActive = (t: Trip, today: LocalDate): boolean => tripCovers(t, ep(today))

export const Trip = {
  parseAll(raw: string): Trip[] {
    const out: Trip[] = []
    for (const t of raw.split(';')) {
      const p = t.split('|')
      if (p.length !== 4) continue
      const budget = toDoubleOrNull(p[1]); const start = toLongOrNull(p[2]); const end = toLongOrNull(p[3])
      if (budget == null || start == null || end == null) continue
      out.push(makeTrip(p[0], budget, start, end))
    }
    return out
  },
  encodeAll(trips: Trip[]): string {
    return trips.map((t) => `${t.name.replace(/\|/g, ' ').replace(/;/g, ' ')}|${ktNum(t.budget)}|${t.start}|${t.end}`).join(';')
  },
}

export interface TripStatus { trip: Trip; spent: number; left: number; daysLeft: number; perDayLeft: number }

/** Los viajes guardados. Lo rellena el almacén (store.ts) al leer los ajustes (`tripsRaw`). */
export const Trips = {
  all: [] as Trip[],

  active(today: LocalDate = todayDate()): Trip | null { return Trips.all.find((t) => tripIsActive(t, today)) ?? null },
  /** Un pago es del viaje si cae en sus días (y no es un recibo fijo). */
  covers(e: Expense): boolean { return e.billId == null && Trips.all.some((t) => tripCovers(t, e.epochDay)) },

  status(d: FinanceData, trip: Trip): TripStatus {
    const spent = sumOf(d.spending.filter((e) => tripCovers(trip, e.epochDay) && e.billId == null), (e) => e.amount)
    const daysLeft = clamp(trip.end - ep(d.today) + 1, 0, trip.days)
    const left = trip.budget - spent
    return { trip, spent, left, daysLeft, perDayLeft: daysLeft > 0 ? left / daysLeft : 0.0 }
  },
}

// ---------- Resumen de la noche ----------

export const NightSummary = {
  /** El aviso de las 21:00: lo gastado hoy frente a lo que tocaba, si mañana te cobran algo y cómo va el viaje. */
  of(d: FinanceData, perDay: number | null, fmt: (v: number) => string): Reminder {
    const spent = TodayLeft.spentToday(d)
    const parts: string[] = []
    const title = spent <= 0.0 ? 'Hoy no has gastado nada'
      : perDay == null || perDay <= 0 ? `Hoy has gastado ${fmt(spent)}`
        : spent <= perDay ? `Hoy has gastado ${fmt(spent)} de ${fmt(perDay)}`
          : `Hoy te has pasado ${fmt(spent - perDay)}`
    if (perDay != null && perDay > 0) {
      parts.push(spent <= 0.0 ? `Día sin gastar: los ${fmt(perDay)} de hoy se reparten en los próximos días.`
        : spent <= perDay ? `Te sobran ${fmt(perDay - spent)}: mañana tendrás un poco más.`
          : `Tocaba ${fmt(perDay)}: lo que te pasaste se descuenta poco a poco de los próximos días.`)
    }
    const t0 = ep(d.today)
    const tomorrow = BillReminders.upcoming(d).filter((c) => c.daysFrom(d.today) === 1 && (c.bill.trialEnds == null || c.bill.trialEnds < t0))
    if (tomorrow.length > 0) parts.push('Mañana te cobran ' + tomorrow.map((c) => `${c.bill.name} (${fmt(c.bill.amount)})`).join(' y ') + '.')
    const t = Trips.active(d.today)
    if (t) {
      const s = Trips.status(d, t)
      parts.push(s.left >= 0 ? `${t.name}: te quedan ${fmt(s.left)} del viaje.` : `${t.name}: llevas ${fmt(-s.left)} por encima del presupuesto.`)
    }
    const text = parts.join(' ')
    return { key: `night-${t0}`, title, text: text.trim() === '' ? 'Mañana más.' : text }
  },
}

// ---------- Retos de ahorro ----------

export type ChallengeKind = 'AVOID' | 'UNDER_DAILY' | 'NO_SPEND'
export const CHALLENGE_KIND_VALUES: ChallengeKind[] = ['AVOID', 'UNDER_DAILY', 'NO_SPEND']

/** Un reto: aguantar `days` días sin un tipo de gasto, por debajo de lo que toca o sin gastar nada. */
export interface Challenge {
  id: string
  title: string
  hint: string
  days: number
  kind: ChallengeKind
  tag: SpendTag | null
  words: string[]
  /** Litros de leche que da la vaca al cumplirlo (= días). */
  litres: number
}
export function makeChallenge(id: string, title: string, hint: string, days: number, kind: ChallengeKind, tag: SpendTag | null = null, words: string[] = []): Challenge {
  return { id, title, hint, days, kind, tag, words, litres: days }
}

export interface ChallengeStatus {
  challenge: Challenge
  start: LocalDate
  day: number
  failedOn: LocalDate | null
  done: boolean
  /** Último día del reto. */
  end: LocalDate
  /** 0…1 */
  progress: number
}
export function makeChallengeStatus(challenge: Challenge, start: LocalDate, day: number, failedOn: LocalDate | null, done: boolean): ChallengeStatus {
  return {
    challenge, start, day, failedOn, done,
    end: plusD(start, challenge.days - 1),
    progress: done ? 1.0 : Math.max(0, day - 1) / challenge.days,
  }
}

const DELIVERY = ['glovo', 'just eat', 'uber eats', 'deliveroo', 'telepizza', 'dominos', 'domino s']

function breaks(c: Challenge, e: Expense): boolean {
  if (c.kind !== 'AVOID') return false
  if (c.tag != null && spendTag(e) === c.tag) return true
  if (c.words.length === 0) return false
  const n = Classifier.normalize(e.note)
  return c.words.some((w) => n.includes(w))
}

const minKey = (keys: Iterable<number>): number | null => { let m: number | null = null; for (const k of keys) if (m == null || k < m) m = k; return m }

export const Challenges = {
  ALL: [
    makeChallenge('delivery', 'Una semana sin pedir a domicilio', 'Ni Glovo, ni Just Eat, ni pizza a casa', 7, 'AVOID', null, DELIVERY),
    makeChallenge('bares', 'Una semana sin bares ni restaurantes', 'Cafés y cañas, en casa', 7, 'AVOID', 'FOOD'),
    makeChallenge('caprichos', 'Una semana sin compras por capricho', 'Ropa, Amazon, cositas… que esperen', 7, 'AVOID', 'SHOPPING'),
    makeChallenge('tres-dias', '3 días por debajo de lo que toca', 'Sin pasarte ningún día', 3, 'UNDER_DAILY'),
    makeChallenge('cero', 'Un día sin gastar nada', 'Ni un euro (los recibos no cuentan)', 1, 'NO_SPEND'),
  ] as Challenge[],

  byId(id: string): Challenge | null { return Challenges.ALL.find((c) => c.id === id) ?? null },

  status(d: FinanceData, c: Challenge, start: LocalDate, perDay: number): ChallengeStatus {
    const today = d.today
    const end = plusD(start, c.days - 1)
    const until = Math.min(ep(today), ep(end))
    const variable = d.spending.filter((e) => !Budgeting.isFixed(e, d.bills) && e.epochDay >= ep(start) && e.epochDay <= until)
    const byDay = new Map<number, number>()
    groupBy(variable, (e) => e.epochDay).forEach((l, k) => byDay.set(k, sumOf(l, (e) => e.amount)))
    let failed: number | null
    if (c.kind === 'AVOID') failed = minKey(variable.filter((e) => breaks(c, e)).map((e) => e.epochDay))
    else if (c.kind === 'UNDER_DAILY') failed = minKey([...byDay].filter(([, v]) => v > Math.max(perDay, 1.0)).map(([k]) => k))
    else failed = minKey([...byDay].filter(([, v]) => v > 0).map(([k]) => k))
    const day = clamp(daysBetween(start, today) + 1, 1, c.days)
    return makeChallengeStatus(c, start, day, failed == null ? null : date(failed), failed == null && isAfter(today, end))
  },

  /** Tres retos que te vienen bien: primero el del tipo de gasto en que más se te va. */
  suggest(d: FinanceData): Challenge[] {
    const from = ep(minusD(d.today, 30))
    const month = d.spending.filter((e) => e.epochDay >= from && !Budgeting.isFixed(e, d.bills))
    const delivery = sumOf(month.filter((e) => { const n = Classifier.normalize(e.note); return DELIVERY.some((w) => n.includes(w)) }), (e) => e.amount)
    const ranked: Array<[Challenge, number]> = sortedByDesc([
      [Challenges.byId('delivery')!, delivery],
      [Challenges.byId('bares')!, sumOf(month.filter((e) => spendTag(e) === 'FOOD'), (e) => e.amount) - delivery],
      [Challenges.byId('caprichos')!, sumOf(month.filter((e) => spendTag(e) === 'SHOPPING'), (e) => e.amount)],
    ] as Array<[Challenge, number]>, (p) => p[1])
    return [ranked[0][0], Challenges.byId('tres-dias')!, Challenges.byId('cero')!]
  },
}

// ---------- Hucha de redondeo ----------

export const RoundUp = {
  /** Lunes de la semana pasada: la hucha se calcula con semanas cerradas, así el importe no cambia. */
  lastWeek(today: LocalDate): LocalDate { return minusWeeks(monday(today), 1) },

  /** Lo que suma redondear al euro cada gasto del día a día de esa semana (3,40 € → 0,60 €). */
  of(d: FinanceData, mon: LocalDate = RoundUp.lastWeek(d.today)): number {
    const a = ep(mon), b = ep(mon) + 6
    const cents = sumOf(d.spending.filter((e) => e.epochDay >= a && e.epochDay <= b && !Budgeting.isFixed(e, d.bills)), (e) => {
      const c = Math.round(e.amount * 100)
      return Math.ceil(c / 100.0) * 100 - c
    })
    return cents / 100.0
  },
}

// ---------- Comparar meses ----------

export interface MonthCompare { month: YearMonth; days: number | null; now: number; before: number; rows: Array<[SpendTag, number, number]> }

export const MonthComparer = {
  /**
   * Este mes frente al anterior, por tipo de gasto (sin fijos). Si es el mes en curso, compara los mismos
   * días (del 1 al de hoy), para que sea justo. Lo que más ha cambiado sale primero.
   */
  of(d: FinanceData, month: YearMonth): MonthCompare | null {
    const prev = ymMinus(month, 1)
    const days = ymEq(month, ymOfDate(d.today)) ? d.today.day : null
    const spend = (m: YearMonth) => Budgeting.variable(d, m).filter((e) => days == null || date(e.epochDay).day <= days)
    const a = spend(month)
    const b = spend(prev)
    if (b.length === 0) return null
    const tags = distinct([...a, ...b].map(spendTag))
    const rows = sortedByDesc(
      tags.map((t): [SpendTag, number, number] => [t, sumOf(a.filter((e) => spendTag(e) === t), (e) => e.amount), sumOf(b.filter((e) => spendTag(e) === t), (e) => e.amount)])
        .filter((r) => r[1] + r[2] >= 1),
      (r) => Math.abs(r[1] - r[2]),
    )
    return { month, days, now: sumOf(a, (e) => e.amount), before: sumOf(b, (e) => e.amount), rows }
  },
}

// ---------- Revolut ----------

/**
 * Lo que pasas a Revolut suele ser para pagar otra cosa con su tarjeta. Si en tus movimientos hay un pago
 * a Revolut sin repartir (la nota solo dice "Revolut"), la app te pregunta en qué se gastó.
 */
export const RevolutAsk = {
  pending(d: FinanceData): Expense[] {
    const from = ep(minusD(d.today, 30))
    return sortedByDesc(d.spending.filter((e) => {
      const n = Classifier.normalize(e.note)
      return n.includes('revolut') && !e.note.includes('·') && e.epochDay >= from && (e.tag.trim() === '' || e.tag === 'OTHER')
    }), (e) => e.epochDay)
  },
}

// ---------- Eventos: varios pagos juntos ("Cine jueves") ----------

/** Un pago dentro de un evento: lo que era, cuánto y su tipo. */
export interface EventPart { note: string; amount: number; tag: string; createdAt: number }

const HEAD = 'EVENTO'

export const Events = {
  /** Texto que se guarda en el gasto del evento: una línea por pago ("Palomitas|6.5|LEISURE|…"). */
  encode(parts: EventPart[]): string {
    return HEAD + '\n' + parts.map((p) => `${p.note.replace(/\|/g, ' ').replace(/\n/g, ' ')}|${ktNum(p.amount)}|${p.tag}|${p.createdAt}`).join('\n')
  },

  /** El desglose de un evento, o null si el gasto no es un evento. */
  parse(raw: string): EventPart[] | null {
    if (!raw.startsWith(HEAD + '\n')) return null
    const out: EventPart[] = []
    for (const l of raw.split(/\r\n|\n|\r/).slice(1)) {
      const p = l.split('|')
      if (p.length < 4) continue
      const amount = toDoubleOrNull(p[1])
      if (amount == null) continue
      out.push({ note: p[0], amount, tag: p[2], createdAt: toLongOrNull(p[3]) ?? 0 })
    }
    return out.length > 0 ? out : null
  },
}

// ---------- Nómina de YouTube ----------

/**
 * Lo que paga YouTube llega como transferencia de Google Ireland. Un ingreso de Google Ireland de más de 100 €
 * entre el día 21 y el 24 es la nómina de YouTube: se enlaza a esa fuente y cuenta como cobrada.
 */
export const YouTubeIncome = {
  matches(note: string, amount: number, date: LocalDate): boolean {
    const n = Classifier.normalize(note)
    return amount > 100 && date.day >= 21 && date.day <= 24 && (n.includes('google ireland') || n.includes('google ire') || n.includes('youtube'))
  },

  /** La fuente de YouTube: la que se llama así o, si no, la variable que cobra hacia el 22. */
  source(sources: IncomeSource[]): IncomeSource | null {
    return sources.find((s) => Classifier.normalize(s.name).includes('youtube')) ?? sources.find((s) => s.variable && s.dayFrom >= 18 && s.dayFrom <= 26) ?? null
  },
}
