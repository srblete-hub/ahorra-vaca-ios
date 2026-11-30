// Port de domain/SpendSearch.kt: "¿Cuánto llevo gastado en…?" por temas (marcas y palabras) o texto libre.
import type { Expense } from '../data/models'
import type { YearMonth } from '../data/dates'
import { date, maxBy, range, sortedByDesc, sumOf, ymEq, ymMinus, ymOfDate, ymOfDay } from './kt'
import { Classifier, SPEND_TAG_INFO, SPEND_TAG_VALUES, spendTag } from './Spend'
import type { SpendTag } from './Spend'
import { Merchants } from './Merchants'
import type { FinanceData } from './Insights'

/** Un tema de búsqueda: sus palabras y marcas, y opcionalmente el tipo de gasto que también cuenta. */
export interface SpendTopic { label: string; words: string[]; tag: SpendTag | null }
const topic = (label: string, words: string[], tag: SpendTag | null = null): SpendTopic => ({ label, words, tag })

/** Lo que llevas gastado en un tema. `count`, `average` y `last` ya calculados. */
export interface SpendSearchResult {
  label: string
  items: Expense[]
  thisMonth: number
  thisYear: number
  total: number
  perMonth: Array<[YearMonth, number]>
  count: number
  average: number
  last: Expense | null
}
export function makeSpendSearchResult(label: string, items: Expense[], thisMonth: number, thisYear: number, total: number, perMonth: Array<[YearMonth, number]>): SpendSearchResult {
  return {
    label, items, thisMonth, thisYear, total, perMonth,
    count: items.length,
    average: items.length === 0 ? 0.0 : total / items.length,
    last: maxBy(items, (e) => e.epochDay) ?? null,
  }
}

/** Busca una palabra dentro del texto: entera si es corta ("bp", "uber"), o dentro de otra si es larga ("gasolin" → "gasolinera"). */
function hasWord(text: string, w: string): boolean {
  const n = Classifier.normalize(w)
  if (n === '') return false
  return n.length >= 5 || n.includes(' ') ? text.includes(n) : ` ${text} `.includes(` ${n} `)
}

const textOf = (e: Expense) => Classifier.normalize(e.note + ' ' + Merchants.clean(e.note) + ' ' + e.rawText)

/**
 * "¿Cuánto llevo gastado en…?": busca por el nombre del comercio y su texto, no por la etiqueta, así que
 * encuentra la gasolina aunque un repostaje esté apuntado como "Otros". Sin IA: listas de palabras y marcas.
 */
export const SpendSearch = {
  TOPICS: [
    topic('Gasolina', ['gasolin', 'gasoil', 'diesel', 'carburante', 'combustible', 'repsol', 'cepsa', 'moeve', 'galp', 'shell', 'bp', 'ballenoil', 'plenoil', 'petroprix', 'petronor', 'esso', 'q8', 'tamoil', 'meroil', 'estacion de servicio', 'waylet']),
    topic('Cine', ['cine', 'cinesa', 'yelmo', 'kinepolis', 'ocine', 'odeon', 'artesiete', 'cinebox', 'mk2', 'verdi', 'golem', 'renoir', 'palomitas']),
    topic('Comida a domicilio', ['glovo', 'just eat', 'uber eats', 'deliveroo', 'telepizza', 'dominos', 'domino s']),
    topic('Súper', [], 'SUPER'),
    topic('Bares y restaurantes', [], 'FOOD'),
    topic('Café', ['cafe', 'cafes', 'cafeteria', 'starbucks', 'costa coffee', 'tim hortons', 'granier']),
    topic('Taxi y Uber', ['taxi', 'uber', 'cabify', 'bolt', 'free now', 'freenow']),
    topic('Parking', ['parking', 'aparcamiento', 'telpark', 'empark', 'saba', 'parclick', 'elparking', 'zona azul']),
    topic('Ropa', [], 'CLOTHES'),
    topic('Gimnasio', ['gym', 'gimnasio', 'basic fit', 'basicfit', 'mcfit', 'altafit', 'vivagym', 'synergym', 'go fit', 'dreamfit', 'fitness']),
    topic('Farmacia', ['farmacia', 'parafarmacia', 'mifarma', 'atida', 'promofarma', 'dosfarma']),
    topic('Amazon', ['amazon', 'amzn']),
    topic('Suscripciones', [], 'SUBSCRIPTIONS'),
    topic('Viajes', [], 'TRAVEL'),
    topic('Bizum enviados', ['bizum a']),
  ] as SpendTopic[],

  matches(e: Expense, t: SpendTopic): boolean {
    if (t.words.length > 0) {
      const text = textOf(e)
      if (t.words.some((w) => hasWord(text, w))) return true
    }
    return t.tag != null && spendTag(e) === t.tag
  },

  /** Un tema conocido si el texto lo nombra ("gasolina", "cine"); si no, búsqueda libre por texto. */
  topicFor(query: string): SpendTopic {
    const q = Classifier.normalize(query)
    const byLabel = SpendSearch.TOPICS.find((t) => { const l = Classifier.normalize(t.label); return l === q || (l.startsWith(q) && q.length >= 3) })
    if (byLabel) return byLabel
    const byWord = SpendSearch.TOPICS.find((t) => t.words.some((w) => Classifier.normalize(w) === q))
    if (byWord) return byWord
    const tag = SPEND_TAG_VALUES.find((x) => Classifier.normalize(SPEND_TAG_INFO[x].label) === q)
    if (tag) return topic(SPEND_TAG_INFO[tag].label, [], tag)
    return topic(query.trim(), [query.trim()])
  },

  of(d: FinanceData, t: SpendTopic): SpendSearchResult {
    const items = sortedByDesc(d.spending.filter((e) => SpendSearch.matches(e, t)), (e) => e.epochDay)
    const m = ymOfDate(d.today)
    const inMonth = (e: Expense, ym: YearMonth) => ymEq(ymOfDay(e.epochDay), ym)
    return makeSpendSearchResult(
      t.label, items,
      sumOf(items.filter((e) => inMonth(e, m)), (e) => e.amount),
      sumOf(items.filter((e) => date(e.epochDay).year === d.today.year), (e) => e.amount),
      sumOf(items, (e) => e.amount),
      range(0, 5).reverse().map((k): [YearMonth, number] => { const ym = ymMinus(m, k); return [ym, sumOf(items.filter((e) => inMonth(e, ym)), (e) => e.amount)] }),
    )
  },
}
