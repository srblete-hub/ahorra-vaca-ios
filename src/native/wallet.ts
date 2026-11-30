// Pagos con Apple Pay apuntados solos (sustituye a leer las notificaciones, que iPhone no permite).
// Una automatización de la app Atajos ("Al pagar con una tarjeta de Wallet") abre:
//   ahorravaca://gasto?importe=12,40 €&comercio=Mercadona&tarjeta=Santander
// y aquí se apunta el gasto con las mismas reglas que PaymentListenerService.record en Android.
import { db, getState, toast } from '../data/store'
import { parseAmount } from '../data/format'
import { todayEpoch } from '../data/dates'
import type { Account } from '../data/models'
import { Classifier } from '../domain'

/** Mismo importe en menos de 3 minutos: es el mismo pago (igual que DUPLICATE_WINDOW_MS en Android). */
const DUPLICATE_WINDOW_MS = 3 * 60_000

export interface WalletPayment {
  amount: number
  merchant: string
  card: string
}

/** Lee el enlace del atajo. Acepta "gasto" y "pago"; null si no es un enlace de pago válido. */
export function parseWalletUrl(url: string): WalletPayment | null {
  let u: URL
  try { u = new URL(url) } catch { return null }
  // ahorravaca://gasto?… → host "gasto" (o pathname "//gasto" según el sistema).
  const action = (u.host || u.pathname.replace(/^\/+/, '')).toLowerCase()
  if (action !== 'gasto' && action !== 'pago') return null
  const q = u.searchParams
  const amount = parseAmount((q.get('importe') ?? q.get('amount') ?? '').replace(/[^\d.,-]/g, ''))
  if (amount == null || amount <= 0) return null
  return {
    amount: Math.round(Math.abs(amount) * 100) / 100,
    merchant: (q.get('comercio') ?? q.get('merchant') ?? '').trim(),
    card: (q.get('tarjeta') ?? q.get('card') ?? '').trim(),
  }
}

/** La cuenta de la que sale: la que se llama como la tarjeta, si no la principal, si no la primera del banco. */
export function accountForCard(card: string, accounts: Account[], mainId: number): number | null {
  const words = card.toLocaleLowerCase('es').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3)
  const byName = accounts.find((a) => a.type !== 'DEBT' && words.some((w) => a.name.toLocaleLowerCase('es').includes(w)))
  if (byName) return byName.id
  if (accounts.some((a) => a.id === mainId)) return mainId
  return accounts.find((a) => a.type === 'BANK')?.id ?? null
}

/** Apunta el pago. Devuelve un texto para avisar, o null si no se apuntó (repetido o sin categorías). */
export function recordWalletPayment(p: WalletPayment, now = Date.now()): string | null {
  const s = getState()
  // Repetido: el atajo se lanzó dos veces o ya lo apuntaste tú.
  if (s.expenses.some((e) => e.fromCard && Math.abs(e.amount - p.amount) < 0.005 && e.createdAt > now - DUPLICATE_WINDOW_MS)) return null
  // Cargo de un recibo que la app ya descontó sola (mismo importe ±10 %, últimos 3 días).
  const since = todayEpoch() - 3
  if (s.expenses.some((e) => e.billId != null && e.epochDay >= since && Math.abs(e.amount - p.amount) <= Math.max(0.05, e.amount * 0.1))) return null

  const note = p.merchant || 'Pago con tarjeta'
  const tag = Classifier.classify(note, s.expenses)
  const categoryId = Classifier.bucketFor(tag, s.categories)
    ?? s.categories.find((c) => !c.isSavings)?.id
    ?? s.categories[0]?.id
  if (categoryId == null) return null
  const accountId = accountForCard(p.card, s.accounts, s.settings.bankMainId)

  db.saveExpense({
    categoryId, amount: p.amount, note, epochDay: todayEpoch(), accountId,
    fromCard: true, sourceApp: p.card ? `Apple Pay · ${p.card}` : 'Apple Pay', createdAt: now,
    tag, rawText: '',
  })
  const acc = s.accounts.find((a) => a.id === accountId)
  return `Apuntado: ${p.amount.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € en ${note}${acc ? ` (de ${acc.name})` : ''}`
}

/** Procesa un enlace abierto por el atajo y avisa. */
export function handleWalletUrl(url: string) {
  const p = parseWalletUrl(url)
  if (!p) return
  const msg = recordWalletPayment(p)
  toast(msg ?? 'Ese pago ya estaba apuntado')
}
