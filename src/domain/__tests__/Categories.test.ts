// Port de CategoriesTest.kt.
import { describe, expect, it } from 'vitest'
import { ld } from '../../data/dates'
import type { Expense } from '../../data/models'
import { Classifier } from '../Spend'
import { makeFinanceData } from '../Insights'
import { WeeklyReader } from '../WeeklyRead'
import { Events, RevolutAsk } from '../Extras'
import type { EventPart } from '../Extras'
import { fixed, minusD, range } from '../kt'
import { acc, cat, ed, exp } from './helpers'

describe('CategoriesTest', () => {
  it('brandsAndGluedWords', () => {
    expect(Classifier.guess('NEOCINE ALMERIA')).toBe('LEISURE')
    expect(Classifier.guess('Cinesa Diagonal')).toBe('LEISURE')
    expect(Classifier.guess('SCUFFERS SL')).toBe('CLOTHES')
    expect(Classifier.guess('Eme Studios')).toBe('CLOTHES')
    expect(Classifier.guess('TWOJEYS')).toBe('CLOTHES')
    expect(Classifier.guess('Zara')).toBe('CLOTHES')
    expect(Classifier.guess('ALCAMPO SA')).toBe('SUPER')
    expect(Classifier.guess('Ballenoil Getafe')).toBe('TRANSPORT')
    expect(Classifier.guess('BurgerLab Malasaña')).toBe('FOOD')
    expect(Classifier.guess('Basic-Fit')).toBe('SPORT')
    // Lo que no se reconoce no se inventa.
    expect(Classifier.guess('Transferencia a Juan')).toBeNull()
  })

  const today = ld(2026, 11, 20)
  const cats = [cat(1, 'Necesidades', 50.0), cat(2, 'Ocio', 30.0)]
  const data = (e: Expense[]) => makeFinanceData({
    today, accounts: [acc(1, 'Santander', 'BANK', 900.0)], crypto: [], stocks: [], categories: cats, expenses: e,
    incomes: [], sources: [], bills: [], snapshots: [],
  })

  it('oneRefuelIsNotASpike', () => {
    // Repostar cada 3-4 semanas: la semana que toca no es "transporte +100 %".
    let id = 1
    const e = [
      ...range(0, 5).map((k) => exp(id++, 1, 30.0, 'Repsol', ed(minusD(today, 25 * k)))),
      ...range(1, 60).map((k) => exp(id++, 2, 6.0, 'Bar Pepe', ed(minusD(today, k)))),
    ]
    const r = WeeklyReader.of(data(e), (v) => `${fixed(v, 0)} €`)
    expect(r == null || r.insights.every((i) => i.tag !== 'TRANSPORT')).toBe(true)
  })

  it('revolutTopUpAsksWhereItWent', () => {
    const e = exp(1, 1, 30.0, 'Revolut', ed(minusD(today, 1)))
    expect(RevolutAsk.pending(data([e])).length).toBe(1)
    const done = { ...e, note: 'Revolut · Ocio', tag: 'LEISURE' }
    expect(RevolutAsk.pending(data([done])).length).toBe(0)
  })

  it('importedDictionaryWithoutFalsePositives', () => {
    expect(Classifier.guess('Peluqueria canina Luna')).toBe('PETS')
    expect(Classifier.guess('Frutas y verduras Paco')).toBe('SUPER')
    expect(Classifier.guess('Costa Coffee Atocha')).toBe('FOOD')
    expect(Classifier.guess('Waylet Repsol')).toBe('TRANSPORT')
    expect(Classifier.guess('Cirque du Soleil')).toBe('LEISURE')
    // Palabras peligrosas que se quitaron a mano.
    expect(Classifier.guess('Pago con Mastercard')).not.toBe('EDUCATION')
    expect(Classifier.guess('Caja Rural')).not.toBe('GIFTS')
  })

  it('eventKeepsItsBreakdown', () => {
    const parts: EventPart[] = [{ note: 'Entradas', amount: 8.5, tag: 'LEISURE', createdAt: 1 }, { note: 'Palomitas', amount: 6.0, tag: 'FOOD', createdAt: 2 }]
    const back = Events.parse(Events.encode(parts))!
    expect(back).toEqual(parts)
    expect(Events.parse('Compra con tarjeta de 12 €')).toBeNull()
  })
})
