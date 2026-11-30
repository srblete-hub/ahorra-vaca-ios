// Port de StatementTest.kt (más una prueba del cobro automático de recibos, BillCharger).
import { describe, expect, it } from 'vitest'
import { ld } from '../../data/dates'
import { makeFinanceData } from '../Insights'
import { MovesExport, StatementMatcher, StatementParser } from '../Statement'
import type { StatementRow } from '../Statement'
import { BillCharger } from '../BillCharger'
import { date, ep, minusD } from '../kt'
import { acc, bill, cat, ed, exp, inc } from './helpers'

const enc = (s: string) => new TextEncoder().encode(s)

/** Un .zip mínimo como el de ZipOutputStream: entradas comprimidas (deflate) con directorio central. */
async function zip(files: Array<[string, string]>): Promise<Uint8Array> {
  const parts: number[] = []
  const central: number[] = []
  const le = (n: number, bytes: number) => Array.from({ length: bytes }, (_, i) => (n >>> (8 * i)) & 0xff)
  for (const [name, text] of files) {
    const raw = enc(text)
    const comp = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())
    const nb = [...enc(name)]
    const offset = parts.length
    parts.push(...le(0x04034b50, 4), ...le(20, 2), ...le(0, 2), ...le(8, 2), ...le(0, 4), ...le(0, 4), ...le(comp.length, 4), ...le(raw.length, 4), ...le(nb.length, 2), ...le(0, 2), ...nb, ...comp)
    central.push(...le(0x02014b50, 4), ...le(20, 2), ...le(20, 2), ...le(0, 2), ...le(8, 2), ...le(0, 4), ...le(0, 4), ...le(comp.length, 4), ...le(raw.length, 4),
      ...le(nb.length, 2), ...le(0, 2), ...le(0, 2), ...le(0, 2), ...le(0, 2), ...le(0, 4), ...le(offset, 4), ...nb)
  }
  const cdOffset = parts.length
  return new Uint8Array([...parts, ...central, ...le(0x06054b50, 4), ...le(0, 2), ...le(0, 2), ...le(files.length, 2), ...le(files.length, 2), ...le(central.length, 4), ...le(cdOffset, 4), ...le(0, 2)])
}

describe('StatementTest', () => {
  it('santanderStyleCsvWithTitleLines', async () => {
    const csv = [
      'Movimientos de la cuenta ES12 0049 ****',
      'Fecha de descarga: 30/11/2026',
      '',
      'Fecha Operación;Fecha Valor;Concepto;Importe;Saldo',
      '28/11/2026;28/11/2026;COMPRA TARJ. MERCADONA S.A.;-23,45;1.234,56',
      '27/11/2026;27/11/2026;BIZUM DE JUANPA;15,00;1.258,01',
      '25/11/2026;26/11/2026;"RECIBO NETFLIX.COM";-13,99;1.243,01',
    ].join('\n')
    const rows = await StatementParser.parse(enc(csv), 'extracto.csv')
    expect(rows.length).toBe(3)
    expect(rows[0].date).toEqual(ld(2026, 11, 28))
    expect(rows[0].amount).toBeCloseTo(-23.45, 3)
    expect(rows[0].balance!).toBeCloseTo(1234.56, 3)
    expect(rows[1].amount).toBeCloseTo(15.0, 3)
    expect(rows[2].concept).toBe('RECIBO NETFLIX.COM')
  })

  it('separateDebitAndCreditColumns', async () => {
    const csv = 'Fecha,Descripción,Cargo,Abono,Saldo\n03/11/2026,Nómina,,1650.00,2000.00\n04/11/2026,Zara,49.95,,1950.05\n'
    const rows = await StatementParser.parse(enc(csv))
    expect(rows.length).toBe(2)
    expect(rows[0].amount).toBeCloseTo(1650.0, 3)
    expect(rows[1].amount).toBeCloseTo(-49.95, 3)
  })

  it('headerlessFileIsDeducedByContent', async () => {
    const csv = '01/11/2026;Cinesa Diagonal;-9,50;500,00\n02/11/2026;Ballenoil;-30,00;470,00\n03/11/2026;Bar Pepe;-4,20;465,80\n'
    const rows = await StatementParser.parse(enc(csv))
    expect(rows.length).toBe(3)
    expect(rows[1].concept).toBe('Ballenoil')
    expect(rows[2].balance!).toBeCloseTo(465.80, 3)
  })

  it('windows1252Csv', async () => {
    // "Descripción" y "Nómina" en Windows-1252 (ó = 0xF3).
    const bytes = new Uint8Array([...enc('Fecha;Descripci'), 0xf3, ...enc('n;Importe\n03/11/2026;N'), 0xf3, ...enc('mina;1650,00\n')])
    const rows = await StatementParser.parse(bytes)
    expect(rows.length).toBe(1)
    expect(rows[0].concept).toBe('Nómina')
  })

  it('excelXlsx', async () => {
    const shared = '<sst><si><t>Fecha</t></si><si><t>Concepto</t></si><si><t>Importe</t></si><si><t>Alcampo &amp; Co</t></si></sst>'
    const sheet = `<worksheet><sheetData>
            <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>
            <row r="2"><c r="A2"><v>46349</v></c><c r="B2" t="s"><v>3</v></c><c r="C2"><v>-41.3</v></c></row>
        </sheetData></worksheet>`
    const bytes = await zip([['xl/sharedStrings.xml', shared], ['xl/worksheets/sheet1.xml', sheet]])
    const rows = await StatementParser.parse(bytes, 'movimientos.xlsx')
    expect(rows.length).toBe(1)
    expect(rows[0].date).toEqual(date(ep(ld(1899, 12, 30)) + 46349))
    expect(rows[0].concept).toBe('Alcampo & Co')
    expect(rows[0].amount).toBeCloseTo(-41.3, 3)
  })

  it('compareFindsOnlyWhatIsMissing', () => {
    const d = ld(2026, 11, 28)
    const row = (dt: typeof d, concept: string, amount: number): StatementRow => ({ date: dt, concept, amount, balance: null })
    const rows = [
      row(d, 'MERCADONA', -23.45),
      row(minusD(d, 1), 'BIZUM DE JUANPA', 15.0),
      row(minusD(d, 3), 'NETFLIX', -13.99),
      row(minusD(d, 3), 'NETFLIX', -13.99), // dos cargos iguales: solo uno estaba apuntado
    ]
    // Mercadona apuntado con un día de diferencia (fecha valor); el Bizum ya entró como ingreso; un Netflix apuntado.
    const expenses = [exp(1, 1, 23.45, 'Mercadona', ed(minusD(d, 1))), exp(2, 1, 13.99, 'Netflix', ed(minusD(d, 3)))]
    const incomes = [inc(1, null, 15.0, 'Bizum de Juanpa', ed(minusD(d, 1)), null)]
    const c = StatementMatcher.compare(rows, expenses, incomes, [])
    expect(c.matched).toBe(3)
    expect(c.fresh.length).toBe(1)
    expect(c.fresh[0].concept).toBe('NETFLIX')
  })

  it('exportCsvOpensInExcel', () => {
    const csv = MovesExport.csv([exp(1, 1, 12.5, 'Cine', ed(ld(2026, 11, 20)), { tag: 'LEISURE' })], [], () => 'Santander')
    expect(csv.startsWith('﻿Fecha;Tipo;Concepto;Categoría;Cuenta;Importe')).toBe(true)
    expect(csv).toContain('2026-11-20;Gasto;"Cine";"Ocio";"Santander";-12,50')
  })

  it('billChargerChargesDueBillsOnce', () => {
    const today = ld(2026, 11, 20)
    const bills = [
      bill(1, 'Netflix', 13.99, 5, { categoryId: 2, accountId: 1 }), // ya pasó este mes
      bill(2, 'Gimnasio', 30.0, 25, { categoryId: 2, accountId: 1 }), // aún no toca
      bill(3, 'Disney+', 9.99, 5, { categoryId: 2, accountId: 1, trialEnds: ed(ld(2026, 11, 30)) }), // en prueba
      bill(4, 'Luz', 50.0, 5, { categoryId: 1 }), // sin cuenta: no se cobra sola
    ]
    const d = (paid = [] as ReturnType<typeof exp>[]) => makeFinanceData({
      today, accounts: [acc(1, 'Santander', 'BANK', 500.0)], crypto: [], stocks: [], categories: [cat(1, 'Necesidades', 50), cat(2, 'Ocio', 30)],
      expenses: paid, incomes: [], sources: [], bills, snapshots: [],
    })
    // Visto hoy por primera vez: el cobro del día 5 es de antes, ya estaba en el saldo.
    const first = BillCharger.chargeDue(d(), bills, today, {})
    expect(first.charges.length).toBe(0)
    expect(first.seen['seen-1']).toBe(ed(today))
    // Visto desde el día 1: se cobra Netflix (suscripción) el día 5.
    const r = BillCharger.chargeDue(d(), bills, today, { 'seen-1': ed(ld(2026, 11, 1)) })
    expect(r.charges.length).toBe(1)
    expect(r.charges[0]).toMatchObject({ billId: 1, amount: 13.99, epochDay: ed(ld(2026, 11, 5)), accountId: 1, tag: 'SUBSCRIPTIONS', note: 'Netflix' })
    // Ya pagado este mes: no se repite.
    const paid = exp(9, 2, 13.99, 'Netflix', ed(ld(2026, 11, 5)), { billId: 1 })
    expect(BillCharger.chargeDue(d([paid]), bills, today, { 'seen-1': ed(ld(2026, 11, 1)) }).charges.length).toBe(0)
    // "Ya me lo han cobrado": el de este mes, el día del cobro (o hoy si aún no ha llegado).
    expect(BillCharger.chargeNow(bills[1], today).epochDay).toBe(ed(today))
    expect(BillCharger.chargeNow(bills[0], today).epochDay).toBe(ed(ld(2026, 11, 5)))
  })
})
