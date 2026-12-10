// Port de CashPlanTest.kt.
import { describe, expect, it } from 'vitest'
import { ld } from '../../data/dates'
import { makeFinanceData } from '../Insights'
import { CashPlanner } from '../CashPlan'
import { YouTubeIncome } from '../Extras'
import { acc, cat, ed, inc, src } from './helpers'

describe('CashPlanTest', () => {
  /** El caso de Pablo: 292,63 € el 30 de noviembre, nómina el 2, colchón de 150 € y un YouTube del 22 que no se apuntó. */
  it('incomeWhoseWindowPassedIsNotCountedAsComing', () => {
    const today = ld(2026, 11, 30)
    const sources = [
      src(1, 'Nómina', false, 1650.0, 2, 2, { accountId: 1 }),
      src(2, 'YouTube', true, 400.0, 22, 22, { accountId: 1 }),
    ]
    // La nómina de noviembre ya entró (el 2).
    const incomes = [inc(1, 1, 1650.0, 'Nómina', ed(ld(2026, 11, 2)), 1)]
    const d = makeFinanceData({
      today, accounts: [acc(1, 'Santander', 'BANK', 292.63)], crypto: [], stocks: [],
      categories: [cat(1, 'Necesidades', 50.0)], expenses: [], incomes, sources, bills: [], snapshots: [],
    })
    const c = CashPlanner.of(d, 150.0)!
    expect(c.payday).toEqual(ld(2026, 12, 2))
    expect(c.days).toBe(2)
    // (292,63 − 150) / 2 = 71,31 € al día; antes salían 217,76 € porque contaba el YouTube como si fuera a entrar hoy.
    expect(Math.abs(c.perDayBefore - 71.315)).toBeLessThanOrEqual(0.01)
  })

  it('googleIrelandIsTheYouTubePay', () => {
    const d22 = ld(2026, 11, 22)
    expect(YouTubeIncome.matches('TRANSFERENCIA DE GOOGLE IRELAND LIMITED', 312.45, d22)).toBe(true)
    expect(YouTubeIncome.matches('GOOGLE IRELAND LIMITED', 4.99, d22)).toBe(false) // poco: una devolución de Google Play
    expect(YouTubeIncome.matches('GOOGLE IRELAND LIMITED', 312.45, ld(2026, 11, 10))).toBe(false) // fuera del 21 al 24
    const sources = [src(1, 'Nómina', false, 1650.0, 2, 2), src(2, 'YouTube', true, 400.0, 22, 22)]
    expect(YouTubeIncome.source(sources)!.id).toBe(2)
  })
})
