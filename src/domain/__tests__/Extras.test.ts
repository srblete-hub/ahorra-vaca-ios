// Port de ExtrasTest.kt.
import { afterEach, describe, expect, it } from 'vitest'
import { ld } from '../../data/dates'
import type { LocalDate } from '../../data/dates'
import type { Expense, RecurringBill } from '../../data/models'
import { makeFinanceData } from '../Insights'
import { Budgeting } from '../Budget'
import { TodayLeft } from '../TodayLeft'
import { Challenges, makeTrip, MonthComparer, NightSummary, RoundUp, Trip, Trips } from '../Extras'
import { minusD, plusD } from '../kt'
import { acc, bill, cat, ed, exp, fmt } from './helpers'

describe('ExtrasTest', () => {
  const today = ld(2026, 11, 20) // viernes
  let id = 1
  const e = (amount: number, note: string, day: LocalDate, tag = '') => exp(id++, 2, amount, note, ed(day), { tag })
  const data = (list: Expense[], bills: RecurringBill[] = []) => makeFinanceData({
    today, accounts: [acc(1, 'Santander', 'BANK', 800.0)], crypto: [], stocks: [],
    categories: [cat(1, 'Necesidades', 50.0), cat(2, 'Ocio', 30.0)], expenses: list, incomes: [], sources: [], bills, snapshots: [],
  })

  afterEach(() => { Trips.all = [] })

  it('nightSummaryTellsTodayAndTomorrowBills', () => {
    const d = data([e(12.0, 'Bar Pepe', today), e(3.0, 'Café', today)], [bill(1, 'Netflix', 13.99, 21, { categoryId: 2 })])
    const r = NightSummary.of(d, 20.0, fmt)
    expect(r.title).toBe('Hoy has gastado 15.00 € de 20.00 €')
    expect(r.text).toContain('Te sobran 5.00 €')
    expect(r.text).toContain('Mañana te cobran Netflix (13.99 €)')
    expect(NightSummary.of(d, 10.0, fmt).title).toBe('Hoy te has pasado 5.00 €')
    expect(NightSummary.of(data([]), 20.0, fmt).title).toBe('Hoy no has gastado nada')
  })

  it('tripSpendingGoesApartFromTheDayToDay', () => {
    const trip = makeTrip('Lisboa', 300.0, ed(minusD(today, 1)), ed(plusD(today, 2)))
    Trips.all = [trip]
    const inTrip = e(40.0, 'Restaurante', today)
    const before = e(10.0, 'Café', minusD(today, 3))
    const d = data([inTrip, before])
    expect(Budgeting.isFixed(inTrip, [])).toBe(true)
    expect(Budgeting.isFixed(before, [])).toBe(false)
    expect(TodayLeft.spentToday(d)).toBeCloseTo(0.0, 3)
    const s = Trips.status(d, trip)
    expect(s.left).toBeCloseTo(260.0, 3)
    expect(s.daysLeft).toBe(3)
    expect(Trip.parseAll(Trip.encodeAll([trip]))).toEqual([trip])
  })

  it('challengesProgressFailAndFinish', () => {
    const c = Challenges.byId('bares')!
    const start = minusD(today, 2)
    const ok = Challenges.status(data([e(30.0, 'Mercadona', today)]), c, start, 20.0)
    expect(ok.failedOn).toBeNull(); expect(ok.done).toBe(false); expect(ok.day).toBe(3)
    const broken = Challenges.status(data([e(8.0, 'Cervecería La Plaza', minusD(today, 1))]), c, start, 20.0)
    expect(broken.failedOn).toEqual(minusD(today, 1))
    const finished = Challenges.status(data([]), c, minusD(today, 7), 20.0)
    expect(finished.done).toBe(true)
    const zero = Challenges.status(data([e(1.0, 'Chicle', minusD(today, 1))]), Challenges.byId('cero')!, minusD(today, 1), 20.0)
    expect(zero.failedOn).not.toBeNull()
    expect(Challenges.suggest(data([])).length).toBe(3)
  })

  it('roundUpUsesLastClosedWeek', () => {
    // Semana pasada: lunes 9 a domingo 15.
    const d = data([e(3.40, 'Café', ld(2026, 11, 10)), e(9.99, 'Libro', ld(2026, 11, 15)), e(2.0, 'Pan', ld(2026, 11, 12)), e(7.30, 'Hoy', today)])
    expect(RoundUp.lastWeek(today)).toEqual(ld(2026, 11, 9))
    expect(RoundUp.of(d)).toBeCloseTo(0.61, 3)
  })

  it('compareSameDaysOfLastMonth', () => {
    const d = data([
      e(50.0, 'Mercadona', minusD(today, 2)), e(20.0, 'Bar', minusD(today, 1)),
      e(30.0, 'Mercadona', ld(2026, 10, 5)), e(40.0, 'Bar', ld(2026, 10, 10)),
      e(500.0, 'Zara', ld(2026, 10, 28)), // después del día 20: no cuenta
    ])
    const c = MonthComparer.of(d, { year: 2026, month: 11 })!
    expect(c.days).toBe(20)
    expect(c.now).toBeCloseTo(70.0, 3); expect(c.before).toBeCloseTo(70.0, 3)
    expect(c.rows.length).toBe(2)
  })
})
