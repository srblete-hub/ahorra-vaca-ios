// Port de StatementTest.kt (más una prueba del cobro automático de recibos, BillCharger).
import { describe, expect, it } from 'vitest'
import { ld } from '../../data/dates'
import { makeFinanceData } from '../Insights'
import { MovesExport, StatementMatcher, StatementParser } from '../Statement'
import type { StatementRow } from '../Statement'
import { BillCharger } from '../BillCharger'
import { date, ep, minusD, plusD } from '../kt'
import { Events } from '../Extras'
import { XlsReader } from '../XlsReader'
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
  it('balanceIsTheNewestLineWhateverTheOrder', () => {
    const d = ld(2026, 11, 28)
    const newestFirst: StatementRow[] = [{ date: d, concept: 'B', amount: -5.0, balance: 100.0 }, { date: d, concept: 'A', amount: -10.0, balance: 105.0 }, { date: minusD(d, 1), concept: 'C', amount: -1.0, balance: 115.0 }]
    expect(StatementMatcher.lastBalance(newestFirst)!).toBeCloseTo(100.0, 3)
    expect(StatementMatcher.lastBalance([...newestFirst].reverse())!).toBeCloseTo(100.0, 3)
  })

  it('eventsMatchPaymentByPaymentAndRepeatsAreFound', () => {
    const d = ld(2026, 11, 20)
    const event = exp(1, 2, 14.5, 'Cine jueves', ed(d), { rawText: Events.encode([{ note: 'Entradas', amount: 8.5, tag: 'LEISURE', createdAt: 1 }, { note: 'Palomitas', amount: 6.0, tag: 'FOOD', createdAt: 2 }]) })
    const rows: StatementRow[] = [{ date: d, concept: 'CINESA', amount: -8.5, balance: null }, { date: d, concept: 'CINESA BAR', amount: -6.0, balance: null }]
    expect(StatementMatcher.compare(rows, [event], [], []).fresh).toEqual([])
    // Un gasto traído de un extracto anterior que repite uno de tarjeta.
    const card = exp(2, 1, 23.45, 'Mercadona', ed(d), { fromCard: true })
    const imported = exp(3, 1, 23.45, 'COMPRA TARJ MERCADONA', ed(plusD(d, 1)), { sourceApp: 'Extracto' })
    expect(StatementMatcher.repeatedExpenses([card, imported])).toEqual([imported])
  })

  it('availableTodaySubtractsHeldPayments', () => {
    const d = ld(2026, 11, 28)
    const rows: StatementRow[] = [{ date: d, concept: 'MERCADONA', amount: -20.0, balance: 1000.0 }, { date: minusD(d, 1), concept: 'NOMINA', amount: 1500.0, balance: 1020.0 }]
    const inStatement = exp(1, 1, 20.0, 'Mercadona', ed(d), { accountId: 1, fromCard: true })
    const held = exp(2, 1, 35.5, 'Zara', ed(plusD(d, 2)), { accountId: 1, fromCard: true }) // aún no sale en el extracto
    const otherAccount = exp(3, 1, 10.0, 'Bar', ed(plusD(d, 1)), { accountId: 9 })
    const c = StatementMatcher.compare(rows, [inStatement, held, otherAccount], [], [], 1, null, plusD(d, 2))
    expect(c.lastBalance!).toBeCloseTo(1000.0, 3)
    expect(c.pending).toEqual([held])
    expect(c.availableToday!).toBeCloseTo(964.5, 3)
    // Si el archivo pone su "Saldo disponible", manda ese.
    const c2 = StatementMatcher.compare(rows, [inStatement, held], [], [], 1, 970.0, plusD(d, 2))
    expect(c2.availableToday!).toBeCloseTo(970.0, 3)
  })

  it('declaredAvailableAndHtmlXls', async () => {
    const html = `<html><body><table>
            <tr><td>Saldo disponible:</td><td>1.234,56 €</td></tr>
            <tr><th>Fecha Operación</th><th>Concepto</th><th>Importe</th><th>Saldo</th></tr>
            <tr><td>28/11/2026</td><td>COMPRA ZARA</td><td>-49,95</td><td>1.284,51</td></tr>
        </table></body></html>`
    const f = await StatementParser.parseFile(enc(html), 'movimientos.xls')
    expect(f.rows.length).toBe(1)
    expect(f.rows[0].amount).toBeCloseTo(-49.95, 3)
    expect(f.declaredAvailable!).toBeCloseTo(1234.56, 3)
  })

  // Extra (web): un .xls de verdad (BIFF8 dentro de un contenedor OLE2), hecho a mano: SST con CONTINUE, LABELSST, LABEL, NUMBER, RK, MULRK.
  it('oldExcelXlsIsRead', async () => {
    const serial = ed(ld(2026, 11, 28)) - ed(ld(1899, 12, 30))
    const xls = buildXls(serial)
    expect(XlsReader.isXls(xls)).toBe(true)
    const table = XlsReader.read(xls)
    expect(table[0]).toEqual(['Saldo disponible', '1.000,00'])
    expect(table[1]).toEqual(['Fecha', 'Concepto', 'Importe'])
    expect(table[2]).toEqual([`${serial}.0`, 'Café Málaga', '-49.95'])
    expect(table[3]).toEqual([`${serial}.0`, 'NOMINA EMPRESA LARGA', '1500.0'])
    const f = await StatementParser.parseFile(xls, 'movimientos.xls')
    expect(f.rows.length).toBe(2)
    expect(f.rows[0]).toEqual({ date: ld(2026, 11, 28), concept: 'Café Málaga', amount: -49.95, balance: null })
    expect(f.rows[1].amount).toBeCloseTo(1500.0, 3)
    expect(f.declaredAvailable).toBeCloseTo(1000.0, 3)
    expect(StatementParser.diagnose(new Uint8Array(0), 'x.xls')).toContain('No he podido abrir x.xls')
    expect(StatementParser.diagnose(enc('%PDF-1.4'), 'e.pdf')).toBe('e.pdf es un PDF. Descarga los movimientos en Excel desde el banco: el PDF no lo leo.')
  })
})

/** Un .xls mínimo: cabecera OLE2 + FAT + directorio + flujo "Workbook" (≥ 4096 bytes, sin mini stream). */
function buildXls(serial: number): Uint8Array {
  const rec = (type: number, body: number[]) => [type & 0xff, type >> 8, body.length & 0xff, body.length >> 8, ...body]
  const u16 = (v: number) => [v & 0xff, (v >> 8) & 0xff]
  const u32 = (v: number) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff]
  const f64 = (v: number) => { const b = new DataView(new ArrayBuffer(8)); b.setFloat64(0, v, true); return [...new Uint8Array(b.buffer)] }
  const str8 = (s: string) => [...s].map((c) => c.charCodeAt(0))
  const cell = (r: number, c: number) => [...u16(r), ...u16(c), ...u16(0)]
  const rk = (v100: number) => u32(((v100 << 2) | 3) >>> 0) // entero × 100
  // SST: "Fecha", "Concepto", "Importe", "NOMINA EMPRESA LARGA" (cortado: "NOMINA " | CONTINUE "EMPRESA LARGA"), "Saldo disponible"
  const sstStrings = [[...u16(5), 0, ...str8('Fecha')], [...u16(8), 0, ...str8('Concepto')], [...u16(7), 0, ...str8('Importe')]]
  const sst = rec(0x00fc, [...u32(5), ...u32(5), ...sstStrings.flat(), ...u16(20), 0, ...str8('NOMINA ')])
  const cont = rec(0x003c, [0, ...str8('EMPRESA LARGA'), ...u16(16), 0, ...str8('Saldo disponible')])
  const utf16 = (s: string) => [...s].flatMap((c) => u16(c.charCodeAt(0)))
  const wb = [
    ...rec(0x0809, [...u16(0x0600), ...u16(0x0005), ...new Array(12).fill(0)]), ...sst, ...cont, ...rec(0x000a, []),
    ...rec(0x0809, [...u16(0x0600), ...u16(0x0010), ...new Array(12).fill(0)]),
    ...rec(0x00fd, [...cell(0, 0), ...u32(4)]), ...rec(0x0204, [...cell(0, 1), ...u16(8), 0, ...str8('1.000,00')]),
    ...rec(0x00fd, [...cell(1, 0), ...u32(0)]), ...rec(0x00fd, [...cell(1, 1), ...u32(1)]), ...rec(0x00fd, [...cell(1, 2), ...u32(2)]),
    ...rec(0x0203, [...cell(2, 0), ...f64(serial)]), ...rec(0x0204, [...cell(2, 1), ...u16(11), 1, ...utf16('Café Málaga')]), ...rec(0x027e, [...cell(2, 2), ...rk(-4995)]),
    // MULRK: la fecha (RK entero) y un 0 en la columna 1, que luego pisa el texto
    ...rec(0x00bd, [...u16(3), ...u16(0), ...u16(0), ...u32(((serial << 2) | 2) >>> 0), ...u16(0), ...rk(0), ...u16(1)]),
    ...rec(0x00fd, [...cell(3, 1), ...u32(3)]), ...rec(0x0203, [...cell(3, 2), ...f64(1500)]),
    ...rec(0x000a, []),
  ]
  while (wb.length < 4200) wb.push(...rec(0x00ff, new Array(60).fill(0)))
  const S = 512
  const wbSecs = Math.ceil(wb.length / S)
  const header = new Uint8Array(S)
  header.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])
  const hv = new DataView(header.buffer)
  hv.setUint16(0x18, 0x3e, true); hv.setUint16(0x1a, 3, true); hv.setUint16(0x1c, 0xfffe, true)
  hv.setUint16(0x1e, 9, true); hv.setUint16(0x20, 6, true)
  hv.setInt32(0x2c, 1, true); hv.setInt32(0x30, 1, true); hv.setInt32(0x38, 4096, true); hv.setInt32(0x3c, -2, true); hv.setInt32(0x44, -2, true)
  for (let i = 0; i < 109; i++) hv.setInt32(0x4c + i * 4, i === 0 ? 0 : -1, true)
  const fat = new DataView(new ArrayBuffer(S))
  for (let i = 0; i < S / 4; i++) fat.setInt32(i * 4, -1, true)
  fat.setInt32(0, -3, true); fat.setInt32(4, -2, true)
  for (let i = 0; i < wbSecs; i++) fat.setInt32((2 + i) * 4, i === wbSecs - 1 ? -2 : 3 + i, true)
  const dir = new Uint8Array(S)
  const dv = new DataView(dir.buffer)
  const entry = (n: number, name: string, type: number, start: number, size: number) => {
    const b = n * 128
    ;[...name].forEach((c, i) => dv.setUint16(b + i * 2, c.charCodeAt(0), true))
    dv.setUint16(b + 64, (name.length + 1) * 2, true); dir[b + 66] = type
    dv.setInt32(b + 116, start, true); dv.setUint32(b + 120, size, true)
  }
  entry(0, 'Root Entry', 5, -2, 0)
  entry(1, 'Workbook', 2, 2, wb.length)
  const out = new Uint8Array(S * (3 + wbSecs))
  out.set(header, 0); out.set(new Uint8Array(fat.buffer), S); out.set(dir, 2 * S); out.set(wb, 3 * S)
  return out
}
