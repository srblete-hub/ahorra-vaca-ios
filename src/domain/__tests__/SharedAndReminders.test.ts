// Port de SharedAndRemindersTest.kt.
import { describe, expect, it } from 'vitest'
import { ld } from '../../data/dates'
import type { Expense, RecurringBill } from '../../data/models'
import { makeFinanceData } from '../Insights'
import { SharedReader } from '../SharedReader'
import { BillReminders } from '../BillReminders'
import { minusD, plusD } from '../kt'
import { acc, bill, cat, ed, exp, fmt } from './helpers'

describe('SharedAndRemindersTest', () => {
  const today = ld(2026, 11, 20)

  // ---------- Compartir con la app ----------

  it('ticketTakesTheTotalNotTheSubtotalNorTheCash', () => {
    const ticket = [
      'MERCADONA S.A.',
      'C/ Mayor 12 - 28013 Madrid',
      'NIF A-46103834',
      'FACTURA SIMPLIFICADA 18/11/2026 19:42',
      'LECHE ENTERA 6 x 0,95     5,70',
      'PAN BARRA                 0,65',
      'TOMATE                    2,13',
      'SUBTOTAL                  7,80',
      'IVA 10%                   0,68',
      'TOTAL (€)                 8,48',
      'EFECTIVO ENTREGADO       10,00',
      'CAMBIO                    1,52',
    ].join('\n')
    const e = SharedReader.read(ticket, today, 'ticket')!
    expect(e.amount!).toBeCloseTo(8.48, 3)
    expect(e.note).toBe('Mercadona')
    expect(e.day).toEqual(ld(2026, 11, 18))
    expect(e.income).toBe(false)
  })

  it('totalOnTheNextLine', () => {
    const e = SharedReader.read('BAR PEPE\nCAÑA 2,00\nTOTAL\n12,40\nGRACIAS', today, 'ticket')!
    expect(e.amount!).toBeCloseTo(12.40, 3)
    expect(e.note).toBe('Bar Pepe')
  })

  it('bankTextAndTricount', () => {
    const bank = SharedReader.read('Compra con tarjeta de 23,45 € en ZARA ESPAÑA el 19/11', today)!
    expect(bank.amount!).toBeCloseTo(23.45, 3)
    expect(bank.note.startsWith('Zara')).toBe(true)
    const tri = SharedReader.read('Cena del sábado\nPagado por Juanpa: 60,00 €\nTu parte: 30,00 €', today)!
    expect(tri.amount!).toBeCloseTo(30.0, 3)
    expect(tri.note).toBe('Cena del sábado')
    const refund = SharedReader.read('Has recibido una devolución de 15,00 € de Amazon', today)!
    expect(refund.income).toBe(true)
  })

  it('nothingToReadGivesNoAmount', () => {
    expect(SharedReader.read('   ', today)).toBeNull()
    expect(SharedReader.read('Mira esta foto', today)!.amount).toBeNull()
  })

  // ---------- Avisos de cobro ----------

  const data = (bills: RecurringBill[], bankBalance = 500.0, paid: Expense[] = []) => makeFinanceData({
    today, accounts: [acc(1, 'Santander', 'BANK', bankBalance)], crypto: [], stocks: [],
    categories: [cat(1, 'Necesidades', 50.0), cat(2, 'Ocio', 30.0)], expenses: paid, incomes: [], sources: [], bills, snapshots: [],
  })

  it('nextChargeSkipsPaidMonths', () => {
    const netflix = bill(1, 'Netflix', 13.99, 22, { categoryId: 2 })
    expect(BillReminders.next(data([netflix]), netflix)).toEqual(ld(2026, 11, 22))
    const paid = exp(1, 2, 13.99, 'Netflix', ed(today), { billId: 1 })
    expect(BillReminders.next(data([netflix], 500.0, [paid]), netflix)).toEqual(ld(2026, 12, 22))
    const early = bill(2, 'Spotify', 11.99, 5, { categoryId: 2 })
    expect(BillReminders.next(data([early]), early)).toEqual(ld(2026, 12, 5))
  })

  it('remindsOnceBeforeEachCharge', () => {
    const netflix = bill(1, 'Netflix', 13.99, 22, { categoryId: 2 })
    const r = BillReminders.due(data([netflix]), 2, new Set(), fmt)
    expect(r.length).toBe(1)
    expect(r[0].title).toBe('El domingo 22 te cobran Netflix')
    // Ya avisado: no se repite. Con 1 día de antelación aún no toca.
    expect(BillReminders.due(data([netflix]), 2, new Set([r[0].key]), fmt).length).toBe(0)
    expect(BillReminders.due(data([netflix]), 1, new Set(), fmt).length).toBe(0)
    // Sin aviso para esa suscripción.
    expect(BillReminders.due(data([{ ...netflix, remind: false }]), 2, new Set(), fmt).length).toBe(0)
  })

  it('trialEndingAndLowBank', () => {
    const trial = bill(1, 'Disney+', 9.99, 1, { categoryId: 2, trialEnds: ed(plusD(today, 1)) })
    const t = BillReminders.due(data([trial]), 2, new Set(), fmt)
    expect(t.find((x) => x.title === 'Tu prueba de Disney+ se acaba mañana')).toBeDefined()

    const rent = bill(2, 'Alquiler', 650.0, 25, { categoryId: 1 })
    const lows = BillReminders.due(data([rent], 400.0), 2, new Set(), fmt).filter((x) => x.title === 'Te queda poco en el banco')
    expect(lows.length).toBe(1)
    expect(lows[0].text).toContain('Te faltan 250.00 €')
    expect(BillReminders.due(data([rent], 900.0), 2, new Set(), fmt).some((x) => x.title === 'Te queda poco en el banco')).toBe(false)
    void minusD
  })
})
