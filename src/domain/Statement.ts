// Port de domain/Statement.kt: leer el extracto del banco (CSV o Excel .xlsx, sin librerías), compararlo con
// lo apuntado y exportar tus movimientos a CSV.
// Diferencia con Kotlin: leer un .xlsx necesita descomprimir (DecompressionStream), así que
// StatementParser.parse() y xlsx() son asíncronos (devuelven una Promise).
import type { Expense, Income, Transfer } from '../data/models'
import type { LocalDate } from '../data/dates'
import { isoDate, lengthOfMonth } from '../data/dates'
import { date, ep, fixed, maxBy, minBy, sortedBy, sortedByDesc, toDoubleOrNull, toLongOrNull } from './kt'
import { PaymentParser } from './PaymentParser'
import { Classifier, SPEND_TAG_INFO, spendTag } from './Spend'

/** Una línea del extracto del banco: `amount` negativo = gasto, positivo = ingreso. */
export interface StatementRow { date: LocalDate; concept: string; amount: number; balance: number | null }

const DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/
const ISO = /^(\d{4})-(\d{2})-(\d{2})/
const NUM = /^[-+−]?\s?[0-9][0-9.,\s ]*$/

function safeDate(year: number, month: number, day: number): LocalDate | null {
  if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > lengthOfMonth(year, month)) return null
  return { year, month, day }
}

function trimChars(s: string, chars: string): string {
  let a = 0
  let b = s.length
  while (a < b && chars.includes(s[a])) a++
  while (b > a && chars.includes(s[b - 1])) b--
  return s.slice(a, b)
}

const unescape = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
const norm = (s: string) => Classifier.normalize(s)
const lines = (t: string) => t.split(/\r\n|\n|\r/)

// ---------- Zip (solo lectura, para el .xlsx) ----------

const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8)
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('deflate-raw')
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(ds)
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** Lee del zip las entradas que pide `want` (por el directorio central, así vale aunque usen "data descriptor"). */
async function unzip(bytes: Uint8Array, want: (name: string) => boolean): Promise<Map<string, Uint8Array>> {
  const out = new Map<string, Uint8Array>()
  // Fin del directorio central: firma 0x06054b50, buscando desde el final (puede llevar comentario).
  let eocd = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (u32(bytes, i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) return out
  const count = u16(bytes, eocd + 10)
  let p = u32(bytes, eocd + 16)
  const dec = new TextDecoder('utf-8')
  for (let k = 0; k < count && p + 46 <= bytes.length; k++) {
    if (u32(bytes, p) !== 0x02014b50) break
    const method = u16(bytes, p + 10)
    const compSize = u32(bytes, p + 20)
    const nameLen = u16(bytes, p + 28), extraLen = u16(bytes, p + 30), commentLen = u16(bytes, p + 32)
    const local = u32(bytes, p + 42)
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen))
    p += 46 + nameLen + extraLen + commentLen
    if (!want(name) || u32(bytes, local) !== 0x04034b50) continue
    const start = local + 30 + u16(bytes, local + 26) + u16(bytes, local + 28)
    const data = bytes.subarray(start, start + compSize)
    if (method === 0) out.set(name, data.slice())
    else if (method === 8) out.set(name, await inflateRaw(data))
  }
  return out
}

/**
 * Lee el extracto que descargas de tu banco (CSV o Excel .xlsx) sin IA: busca la fila de títulos
 * (Fecha, Concepto, Importe, Saldo…) o, si no la hay, deduce las columnas por lo que contienen.
 */
export const StatementParser = {
  async parse(bytes: Uint8Array | ArrayBuffer, fileName = ''): Promise<StatementRow[]> {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
    const isZip = b.length > 4 && b[0] === 0x50 && b[1] === 0x4b
    const table = isZip || fileName.toLowerCase().endsWith('.xlsx') ? await StatementParser.xlsx(b) : StatementParser.csv(StatementParser.decode(b))
    return StatementParser.fromTable(table)
  },

  /** UTF-8, y si no cuadra, Windows-1252 (muchos bancos exportan así). */
  decode(b: Uint8Array): string {
    const utf = new TextDecoder('utf-8', { ignoreBOM: true }).decode(b)
    if (utf.includes('�')) return new TextDecoder('windows-1252').decode(b)
    return utf.startsWith('﻿') ? utf.slice(1) : utf
  },

  csv(text: string): string[][] {
    const ls = lines(text).filter((l) => l.trim() !== '')
    if (ls.length === 0) return []
    const sample = ls.slice(0, 20).join('\n')
    const count = (c: string) => sample.split(c).length - 1
    const sep = maxBy([';', '\t', ','], count) ?? ';'
    return ls.map((line) => {
      const out: string[] = []
      let cur = ''
      let q = false
      for (let i = 0; i < line.length; i++) {
        const c = line[i]
        if (c === '"' && q && i + 1 < line.length && line[i + 1] === '"') { cur += '"'; i++ } else if (c === '"') q = !q
        else if (c === sep && !q) { out.push(cur.trim()); cur = '' } else cur += c
      }
      out.push(cur.trim())
      return out
    })
  },

  /** Excel .xlsx: es un zip con XML. Se lee la primera hoja con sus textos compartidos. */
  async xlsx(bytes: Uint8Array): Promise<string[][]> {
    const raw = await unzip(bytes, (n) => n === 'xl/sharedStrings.xml' || n.startsWith('xl/worksheets/sheet'))
    const files = new Map<string, string>()
    const dec = new TextDecoder('utf-8')
    raw.forEach((v, k) => files.set(k, dec.decode(v)))
    const shared = [...(files.get('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)]
      .map((si) => [...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => unescape(t[1])).join(''))
    const sheetName = [...files.keys()].filter((k) => k.startsWith('xl/worksheets/sheet')).sort()[0]
    const sheet = sheetName != null ? files.get(sheetName) : undefined
    if (sheet == null) return []
    return [...sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((row) => {
      const cells = new Map<number, string>()
      for (const c of row[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1]
        const ref = /r="([A-Z]+)\d+"/.exec(attrs)?.[1]
        if (ref == null) continue
        const col = [...ref].reduce((acc, ch) => acc * 26 + (ch.charCodeAt(0) - 64), 0) - 1
        const inner = c[2] ?? ''
        const v = /<v>(.*?)<\/v>/.exec(inner)?.[1] ?? /<t[^>]*>([\s\S]*?)<\/t>/.exec(inner)?.[1]
        if (attrs.includes('t="s"')) {
          const idx = v != null ? toLongOrNull(v) : null
          cells.set(col, idx != null ? shared[idx] ?? '' : '')
        } else cells.set(col, unescape(v ?? ''))
      }
      const max = cells.size === 0 ? -1 : Math.max(...cells.keys())
      const out: string[] = []
      for (let i = 0; i <= max; i++) out.push(cells.get(i) ?? '')
      return out
    })
  },

  date(raw: string): LocalDate | null {
    const s = raw.trim()
    const m = DATE.exec(s)
    if (m) {
      const y = Number(m[3])
      return safeDate(y < 100 ? 2000 + y : y, Number(m[2]), Number(m[1]))
    }
    const iso = ISO.exec(s)
    if (iso) return safeDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))
    // Excel guarda las fechas como número de días desde 1899-12-30.
    const v = toDoubleOrNull(s)
    if (v != null && v >= 30000.0 && v <= 60000.0) return date(ep({ year: 1899, month: 12, day: 30 }) + Math.trunc(v))
    return null
  },

  amount(raw: string): number | null {
    let s = raw.trim().replace(/€/g, '').replace(/EUR/gi, '').replace(/−/g, '-').trim()
    if (s === '') return null
    const neg = s.startsWith('-') || (s.startsWith('(') && s.endsWith(')'))
    s = trimChars(s, '-+() ')
    if (!NUM.test(s)) return null
    // Excel guarda los números con punto decimal ("-23.45"); un CSV español, con coma ("-23,45").
    const v = /^\d+\.\d+$/.test(s) ? toDoubleOrNull(s) : PaymentParser.parseNumber(s)
    return v == null ? null : neg ? -v : v
  },

  fromTable(rows: string[][]): StatementRow[] {
    if (rows.length === 0) return []
    const D = StatementParser.date, A = StatementParser.amount
    // 1. Fila de títulos: la primera que nombra una fecha y un importe/cargo.
    const headerIdx = rows.findIndex((r) => {
      const n = r.map(norm)
      return n.some((x) => x.includes('fecha') || x === 'date') && n.some((x) => x.includes('importe') || x.includes('cargo') || x.includes('amount') || x.includes('debe'))
    })
    let dateCol = -1, textCol = -1, amountCol = -1, outCol = -1, inCol = -1, balCol = -1
    let body: string[][]
    if (headerIdx >= 0) {
      const h = rows[headerIdx].map(norm)
      const d1 = h.findIndex((x) => x.startsWith('fecha operacion') || x === 'fecha' || x.startsWith('f operacion'))
      dateCol = d1 >= 0 ? d1 : h.findIndex((x) => x.includes('fecha') || x === 'date')
      textCol = h.findIndex((x) => ['concepto', 'descripcion', 'movimiento', 'detalle', 'description', 'comercio'].some((k) => x.includes(k)))
      amountCol = h.findIndex((x) => x === 'importe' || x.startsWith('importe') || x === 'amount' || x === 'cantidad')
      outCol = h.findIndex((x) => x === 'cargo' || x === 'cargos' || x === 'debe' || x === 'gastos')
      inCol = h.findIndex((x) => x === 'abono' || x === 'abonos' || x === 'haber' || x === 'ingresos')
      balCol = h.findIndex((x) => x.includes('saldo') || x === 'balance')
      body = rows.slice(headerIdx + 1)
    } else {
      // 2. Sin títulos: la columna con fechas, la de números (la de más a la izquierda es el importe, la siguiente el saldo) y la de más texto.
      body = rows
      const sample = rows.filter((r) => r.some((x) => D(x) != null)).slice(0, 30)
      if (sample.length === 0) return []
      const width = Math.max(...sample.map((r) => r.length))
      const share = (col: number, test: (s: string) => boolean) => sample.filter((r) => col < r.length && test(r[col])).length / sample.length
      const cols = Array.from({ length: width }, (_, i) => i)
      const dc = cols.find((c) => share(c, (s) => D(s) != null) > 0.7)
      if (dc == null) return []
      dateCol = dc
      const nums = cols.filter((c) => c !== dateCol && share(c, (s) => A(s) != null && D(s) == null) > 0.7)
      if (nums.length === 0) return []
      amountCol = nums[0]
      balCol = nums[1] ?? -1
      textCol = maxBy(cols.filter((c) => c !== dateCol && !nums.includes(c)), (c) => sample.reduce((acc, r) => acc + (r[c]?.length ?? 0), 0)) ?? -1
    }
    if (dateCol < 0 || (amountCol < 0 && outCol < 0 && inCol < 0)) return []
    const at = (r: string[], i: number): string | undefined => (i >= 0 && i < r.length ? r[i] : undefined)
    const out: StatementRow[] = []
    for (const r of body) {
      const dRaw = at(r, dateCol)
      const d = dRaw != null ? D(dRaw) : null
      if (d == null) continue
      let amt: number | null
      if (amountCol >= 0) { const a = at(r, amountCol); amt = a != null ? A(a) : null } else {
        const oRaw = at(r, outCol), iRaw = at(r, inCol)
        const oa = oRaw != null ? A(oRaw) : null
        const ia = iRaw != null ? A(iRaw) : null
        const o = oa != null ? -Math.abs(oa) : null
        const i = ia != null ? Math.abs(ia) : null
        amt = o != null && o !== 0 ? o : i
      }
      if (amt == null || amt === 0) continue
      const text = (at(r, textCol) ?? '').trim()
      const bRaw = at(r, balCol)
      out.push({ date: d, concept: text === '' ? 'Movimiento' : text, amount: amt, balance: bRaw != null ? A(bRaw) : null })
    }
    return out
  },
}

/** Resultado de comparar el extracto con lo apuntado. */
export interface StatementCompare { rows: StatementRow[]; fresh: StatementRow[]; matched: number; lastBalance: number | null }

export const StatementMatcher = {
  /**
   * Cada línea del extracto busca un movimiento apuntado con el mismo importe (±1 céntimo) y fecha cercana
   * (±3 días: el banco a veces usa la fecha valor). Cada apuntado solo sirve para una línea.
   */
  compare(rows: StatementRow[], expenses: Expense[], incomes: Income[], transfers: Transfer[]): StatementCompare {
    interface Known { day: number; amount: number; used: boolean }
    const known: Known[] = [
      ...expenses.map((e) => ({ day: e.epochDay, amount: -e.amount, used: false })),
      ...incomes.map((i) => ({ day: i.epochDay, amount: i.amount, used: false })),
      ...transfers.flatMap((t) => [{ day: t.epochDay, amount: -t.amount, used: false }, { day: t.epochDay, amount: t.amount, used: false }]),
    ]
    const fresh: StatementRow[] = []
    let matched = 0
    for (const r of sortedBy(rows, (x) => ep(x.date))) {
      const day = ep(r.date)
      const hit = minBy(known.filter((k) => !k.used && Math.abs(k.amount - r.amount) < 0.011 && Math.abs(k.day - day) <= 3), (k) => Math.abs(k.day - day))
      if (hit) { hit.used = true; matched++ } else fresh.push(r)
    }
    // Saldo final: el de la línea más reciente que lo traiga.
    const last = maxBy(rows.filter((x) => x.balance != null), (x) => ep(x.date))?.balance ?? null
    return { rows, fresh: sortedByDesc(fresh, (x) => ep(x.date)), matched, lastBalance: last }
  },
}

/** Tus movimientos en un CSV que abre Excel (separado por ";", con coma decimal). */
export const MovesExport = {
  csv(expenses: Expense[], incomes: Income[], accountName: (id: number | null) => string): string {
    const q = (s: string) => '"' + s.replace(/"/g, '""') + '"'
    const n = (v: number) => fixed(v, 2)
    const rows: Array<[number, number, string[]]> = [
      ...expenses.map((e): [number, number, string[]] => [e.epochDay, e.createdAt, [isoDate(date(e.epochDay)), 'Gasto', q(e.note), q(SPEND_TAG_INFO[spendTag(e)].label), q(accountName(e.accountId)), n(-e.amount)]]),
      ...incomes.map((i): [number, number, string[]] => [i.epochDay, i.createdAt, [isoDate(date(i.epochDay)), 'Ingreso', q(i.note), q('Ingreso'), q(accountName(i.accountId)), n(i.amount)]]),
    ]
    rows.sort((a, b) => b[0] - a[0] || b[1] - a[1])
    return '﻿Fecha;Tipo;Concepto;Categoría;Cuenta;Importe\n' + rows.map((r) => r[2].join(';')).join('\n') + '\n'
  },
}
