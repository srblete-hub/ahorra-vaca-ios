// Port de OriginToolsTest.kt.
import { afterEach, describe, expect, it } from 'vitest'
import { ld } from '../../data/dates'
import { makeFinanceData } from '../Insights'
import { makeTagLimit } from '../Budget'
import { HiddenAccounts, Wealth } from '../FinanceMath'
import { makeSpendRule, SpendRules, spendTag } from '../Spend'
import { CancelLinks, Lessons, Notices, ReviewQueue, Rollover } from '../OriginTools'
import { Milk } from '../VacaLife'
import { Forecaster, LifeEvent, makeLifeEvent } from '../Forecast'
import { acc, cat, ed, exp } from './helpers'

describe('OriginToolsTest', () => {
  afterEach(() => { SpendRules.all = []; HiddenAccounts.ids = new Set() })

  it('rulesWinOverTheGuessAndCanHide', () => {
    const e = exp(1, 1, 12.0, 'PAGO BIZUM A MAMA', ed(ld(2026, 12, 1)))
    const rules = [makeSpendRule('bizum a mama', 'GIFTS', false), makeSpendRule('traspaso propio', null, true)]
    expect(SpendRules.parse(SpendRules.encode(rules))).toEqual(rules)
    SpendRules.all = rules
    expect(spendTag(e)).toBe('GIFTS')
    expect(SpendRules.hides({ ...e, note: 'Traspaso propio a ahorro' })).toBe(true)
    expect(SpendRules.hides(e)).toBe(false)
  })

  it('rolloverAddsWhatWasLeftLastMonth', () => {
    const today = ld(2026, 12, 10)
    const nov = ed(ld(2026, 11, 5))
    const d = makeFinanceData({
      today, accounts: [acc(1, 'Banco', 'BANK', 1000.0)], crypto: [], stocks: [], categories: [cat(1, 'Gastos', 70.0)],
      expenses: [exp(1, 1, 80.0, 'Zara', nov, { tag: 'CLOTHES' })], incomes: [], sources: [], bills: [], snapshots: [],
    })
    const out = Rollover.apply(d, { CLOTHES: makeTagLimit(100.0, false), FOOD: makeTagLimit(50.0, false) }, new Set(['CLOTHES']))
    expect(out.CLOTHES!.monthly).toBeCloseTo(120.0, 2) // sobraron 20
    expect(out.FOOD!.monthly).toBeCloseTo(50.0, 2) // sin arrastre
  })

  it('cancelLinksForKnownSubscriptions', () => {
    expect(CancelLinks.url('NETFLIX.COM')).not.toBeNull()
    expect(CancelLinks.url('Spotify Premium')).not.toBeNull()
    expect(CancelLinks.url('Gimnasio del barrio')).toBeNull()
  })

  it('inboxKeepsTheNewestFirst', () => {
    let raw = ''
    raw = Notices.add(raw, { at: 1, title: 'Primero', text: 'a' })
    raw = Notices.add(raw, { at: 2, title: 'Segundo', text: 'b' })
    expect(Notices.parse(raw).map((n) => n.title)).toEqual(['Segundo', 'Primero'])
    for (let i = 0; i < 80; i++) raw = Notices.add(raw, { at: i, title: `n${i}`, text: '' })
    expect(Notices.parse(raw).length).toBe(60)
  })

  it('lessonsGiveMilk', () => {
    expect(Lessons.ALL.length).toBeGreaterThanOrEqual(8)
    expect(Lessons.ALL.every((l) => l.correct >= 0 && l.correct < l.options.length)).toBe(true)
    expect(Lessons.litres(new Set(['colchon', 'inflacion', 'no-existe']))).toBe(2)
    expect(Milk.wallet(10, 10, 0, 0, 6).earned).toBe(36) // 10 + 20 + 0 + 6
  })

  it('assetsCountInNetWorthButNotAsCash', () => {
    const accounts = () => [acc(1, 'Banco', 'BANK', 1000.0), acc(2, 'Piso', 'PROPERTY', 150000.0), acc(3, 'Hipoteca', 'DEBT', 90000.0)]
    const w = Wealth.of(accounts(), [], [])
    expect(w.available).toBeCloseTo(1000.0, 2)
    expect(w.assets).toBeCloseTo(150000.0, 2)
    expect(w.total).toBeCloseTo(61000.0, 2)
    HiddenAccounts.ids = new Set([2])
    expect(Wealth.of(accounts(), [], []).total).toBeCloseTo(-89000.0, 2)
  })

  it('lifeEventsWithADuration', () => {
    const e = makeLifeEvent('CUSTOM_OUT', 2, 300.0, 3)
    expect([0, 1, 2, 3, 4, 5].map((y) => LifeEvent.activeIn(e, y))).toEqual([false, false, true, true, true, false])
    const base = { netWorth: 0, invested: 0, monthlyIncome: 1000.0, monthlySpend: 500.0, events: [e] }
    expect(Forecaster.yearFlow(base, 1)).toBeCloseTo(500.0 * 12, 2)
    expect(Forecaster.yearFlow(base, 3)).toBeCloseTo(200.0 * 12, 2)
    expect(LifeEvent.parseAll(LifeEvent.encodeAll([e]))).toEqual([e])
    expect(LifeEvent.parseAll('HOME|1|5.0')).toEqual([makeLifeEvent('HOME', 1, 5.0)]) // formato antiguo
  })

  it('reviewQueueOnlyAfterStarting', () => {
    const list = [exp(1, 1, 5.0, 'a', 0, { createdAt: 100 }), exp(2, 1, 5.0, 'b', 0, { createdAt: 300 })]
    expect(ReviewQueue.pending(list, 0)).toEqual([])
    expect(ReviewQueue.pending(list, 200).map((e) => e.id)).toEqual([2])
  })
})
