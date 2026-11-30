// Port de domain/SharedReader.kt: lee lo que compartes con la app (aviso del banco, Tricount, texto de un ticket).
import type { LocalDate } from '../data/dates'
import { today as todayDate, lengthOfMonth } from '../data/dates'
import { ep, minusD } from './kt'
import { BizumParser } from './BizumParser'
import { PaymentParser } from './PaymentParser'
import { Merchants } from './Merchants'

/** Lo que se ha sacado de un texto compartido (o del texto de la foto de un ticket). */
export interface SharedEntry {
  amount: number | null
  note: string
  day: LocalDate
  income: boolean
  /** De dónde viene, para el aviso: "ticket", "texto". */
  from: string
}

const NUM = '(\\d{1,3}(?:[.\\s\\u00A0]\\d{3})+(?:[.,]\\d{2})|\\d+[.,]\\d{2}|\\d+)'
const WITH_CUR = () => new RegExp(`(?:${NUM}\\s?(?:€|eur\\b|euros?\\b))|(?:€\\s?${NUM})`, 'gi')
const DECIMAL = () => /(?<![\d.,])(\d{1,3}(?:[.\s]\d{3})*[.,]\d{2})(?![\d.,])/g
const TOTAL_LINE = /\b(total|importe|a pagar|pagado|tu parte|cargo de|pago de|has pagado|has gastado)\b/i
const NOT_TOTAL = /\b(subtotal|sub-total|base imponible|iva|cuota|entregado|cambio|efectivo entregado|descuento|ahorro)\b/i
const DATE = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/g
const MERCHANT_EN = /\b(?:en|at)\s+([A-Za-zÁÉÍÓÚÑáéíóúñ][^\n,.;:·]{1,38}?)(?=\s+(?:por|con|de|el|on|for)\b|[\n,.;:·]|\s+\d|$)/i
const INCOME = ['has recibido', 'te ha enviado', 'te han enviado', 'ingreso', 'abono', 'te devuelve', 'devolución', 'devolucion', 'reembolso']
const NOISE = [
  'ticket', 'factura', 'simplificada', 'fecha', 'hora', 'nif', 'cif', 'tel', 'telf', 'teléfono', 'http', 'www', '@', 'gracias',
  'total', 'importe', 'iva', 'caja', 'cajero', 'le atendió', 'c/', 'calle', 'avda', 'avenida', 's.l', 'tarjeta', 'visa', 'mastercard',
  'operación', 'operacion', 'pedido', 'nº', 'num', 'hola', 'compartido', 'tricount',
]

/** Primer grupo no vacío de una coincidencia (m.groupValues.drop(1).firstOrNull { it.isNotEmpty() }). */
const firstGroup = (m: RegExpMatchArray): string | null => m.slice(1).find((g) => g != null && g !== '') ?? null
const isLetter = (c: string) => /\p{L}/u.test(c)
const isDigit = (c: string) => /\p{Nd}/u.test(c)

function trimChars(s: string, chars: string): string {
  let a = 0
  let b = s.length
  while (a < b && chars.includes(s[a])) a++
  while (b > a && chars.includes(s[b - 1])) b--
  return s.slice(a, b)
}

/** La línea "TOTAL 23,45" de un ticket (la última, que es la buena), o "Tu parte: 12 €" de Tricount. */
function totalFromLines(lines: string[]): number | null {
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i]
    if (!TOTAL_LINE.test(l) || NOT_TOTAL.test(l)) continue
    const found = [...l.matchAll(DECIMAL()), ...l.matchAll(WITH_CUR())]
      .map((m) => { const g = firstGroup(m); return g == null ? null : PaymentParser.parseNumber(g) })
      .filter((v): v is number => v != null)
    let v: number | null = found.length > 0 ? found[found.length - 1] : null
    // En muchos tickets el importe va en la línea de abajo.
    if (v == null && i + 1 < lines.length) {
      const g = DECIMAL().exec(lines[i + 1])?.[1]
      v = g != null ? PaymentParser.parseNumber(g) : null
    }
    if (v != null && v > 0) return v
  }
  return null
}

function amountWithCurrency(t: string): number | null {
  for (const m of t.matchAll(WITH_CUR())) {
    const g = firstGroup(m)
    const v = g == null ? null : PaymentParser.parseNumber(g)
    if (v != null && v > 0) return v
  }
  return null
}

function largestDecimal(t: string): number | null {
  const vals = [...t.matchAll(DECIMAL())].map((m) => PaymentParser.parseNumber(m[1])).filter((v): v is number => v != null && v >= 0.01 && v <= 5000.0)
  return vals.length === 0 ? null : Math.max(...vals)
}

function tidy(raw: string): string | null {
  const m = trimChars(Merchants.clean(raw), '"\'*- ').slice(0, 40).trim()
  if (m.length < 2) return null
  return m === m.toUpperCase()
    ? m.toLowerCase().split(' ').map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(' ')
    : m
}

function merchant(t: string, lines: string[]): string | null {
  const en = MERCHANT_EN.exec(t)?.[1]
  if (en != null) return tidy(en)
  // En un ticket, el comercio es la primera línea con letras que no es ruido.
  const l = lines.slice(0, 6).find((x) => {
    const ll = x.toLowerCase()
    const digits = [...x].filter(isDigit).length
    return [...x].filter(isLetter).length >= 3 && !NOISE.some((n) => ll.includes(n)) && DECIMAL().exec(x) == null && !(digits > 4)
  })
  return l != null ? tidy(l) : null
}

function safeDate(year: number, month: number, day: number): LocalDate | null {
  if (month < 1 || month > 12 || day < 1 || day > lengthOfMonth(year, month)) return null
  return { year, month, day }
}

/** Fecha del ticket si es de los últimos 60 días; si no, hoy. */
function dateIn(t: string, today: LocalDate): LocalDate | null {
  for (const m of t.matchAll(DATE)) {
    const y = Number(m[3])
    const dt = safeDate(y < 100 ? 2000 + y : y, Number(m[2]), Number(m[1]))
    if (dt != null && ep(dt) <= ep(today) && ep(dt) >= ep(minusD(today, 60))) return dt
  }
  return null
}

/**
 * Lee lo que compartes con la app (un aviso del banco, un gasto de Tricount, el texto de un ticket)
 * y saca importe, comercio y fecha. Solo reglas: sin IA.
 */
export const SharedReader = {
  read(text: string, today: LocalDate = todayDate(), from = 'texto'): SharedEntry | null {
    const t = text.trim()
    if (t === '') return null
    const lower = t.toLowerCase()

    // Un Bizum compartido desde el banco: ya sabemos leerlo.
    const b = BizumParser.parse(null, t)
    if (b) {
      const who = b.person ?? 'alguien'
      return { amount: b.amount, note: (b.incoming ? `Bizum de ${who}` : `Bizum a ${who}`) + (b.concept != null ? ` · ${b.concept}` : ''), day: today, income: b.incoming, from }
    }

    const lines = t.split(/\r\n|\n|\r/).map((l) => l.trim()).filter((l) => l !== '')
    const amount = totalFromLines(lines) ?? amountWithCurrency(t) ?? (from === 'ticket' ? largestDecimal(t) : null)
    return {
      amount,
      note: merchant(t, lines) ?? (from === 'ticket' ? 'Ticket' : ''),
      day: dateIn(t, today) ?? today,
      income: INCOME.some((w) => lower.includes(w)),
      from,
    }
  },
}
