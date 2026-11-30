// Port de OthersAndSearchTest.kt.
import { describe, expect, it } from 'vitest'
import { ld } from '../../data/dates'
import type { Expense } from '../../data/models'
import { makeFinanceData, OthersMoney } from '../Insights'
import { SpendSearch } from '../SpendSearch'
import { minusD, plusM } from '../kt'
import { acc, cat, ed, exp, inc } from './helpers'

describe('OthersAndSearchTest', () => {
  const today = ld(2026, 11, 30)
  const cats = [cat(1, 'Necesidades', 50.0), cat(2, 'Ocio', 30.0)]

  it('othersMoneyIsHeldUntilSpentForThem', () => {
    const got = { ...inc(1, null, 70.0, 'Camisetas Juanpa', ed(minusD(today, 2)), 1), notMine: true }
    const mine = inc(2, null, 1650.0, 'Nómina', ed(minusD(today, 20)), 1)
    expect(OthersMoney.held([], [got, mine])).toBeCloseTo(70.0, 3)
    const bought = exp(1, 2, 45.0, 'Camisetas', ed(today), { notMine: true })
    expect(OthersMoney.held([bought], [got])).toBeCloseTo(25.0, 3)
    // No entra en tus números.
    expect(OthersMoney.mineIncomes([got, mine]).length).toBe(1)
    expect(OthersMoney.mine([bought]).length).toBe(0)
    expect(OthersMoney.what([got])).toEqual(['Camisetas Juanpa'])
  })

  const data = (e: Expense[]) => makeFinanceData({
    today, accounts: [acc(1, 'Santander', 'BANK', 900.0)], crypto: [], stocks: [], categories: cats, expenses: e,
    incomes: [], sources: [], bills: [], snapshots: [],
  })

  it('searchFindsFuelEvenIfMislabelled', () => {
    let id = 1
    const e = [
      exp(id++, 2, 30.0, 'BALLENOIL GETAFE', ed(today), { tag: 'OTHER' }), // mal etiquetado
      exp(id++, 1, 40.0, 'Repsol', ed(plusM(today, -1))),
      exp(id++, 2, 9.5, 'Cinesa Diagonal', ed(today)),
      exp(id++, 2, 6.0, 'Bar Pepe', ed(today)),
    ]
    const fuel = SpendSearch.of(data(e), SpendSearch.topicFor('gasolina'))
    expect(fuel.count).toBe(2)
    expect(fuel.thisMonth).toBeCloseTo(30.0, 3)
    expect(fuel.total).toBeCloseTo(70.0, 3)
    const cine = SpendSearch.of(data(e), SpendSearch.topicFor('Cine'))
    expect(cine.total).toBeCloseTo(9.5, 3)
    // Búsqueda libre por texto.
    expect(SpendSearch.of(data(e), SpendSearch.topicFor('Pepe')).total).toBeCloseTo(6.0, 3)
  })
})
