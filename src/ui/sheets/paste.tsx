// Solo web: en iPhone la app no puede leer las notificaciones del banco (PaymentListenerService en Android).
// Se pega el texto del aviso y se apunta igual que lo haría PaymentRecorder. También sirve para lo que en
// Android se comparte con la app (SharedReader): un gasto de Tricount o el texto de un ticket.
import { useEffect, useMemo, useState } from 'react'
import { AmountField, TextField, parseAmount, useMoney } from '../components'
import { Icon } from '../icons'
import { useNav, type SheetRoute } from '../nav'
import { db, getState, toast, useDB, useSettings } from '../../data/store'
import { today as todayDate, todayEpoch, toEpochDay } from '../../data/dates'
import { money as formatMoney } from '../../data/format'
import {
  BizumParser, Classifier, Merchants, PaymentParser, PaymentRecorder, SharedReader, YouTubeIncome,
  type Bizum, type DetectedPayment, type SharedEntry, type SpendTag,
} from '../../domain'
import { AccountChoices, CategoryChoices, FieldLabel, FormSheet, TagPicker, editable, useCurrencySymbol, useDefaultAccountId } from './form'

type R<N extends SheetRoute['name']> = Extract<SheetRoute, { name: N }>
interface P<N extends SheetRoute['name']> { route: R<N>; onClose: () => void }

type Detected =
  | { kind: 'bizum'; b: Bizum }
  | { kind: 'card'; p: DetectedPayment }
  /** La nómina de YouTube: transferencia de Google Ireland de más de 100 € del 21 al 24 (PaymentListenerService). */
  | { kind: 'youtube'; amount: number; raw: string }
  /** Devolución: dinero que vuelve (un ingreso, no un gasto). */
  | { kind: 'refund'; p: DetectedPayment }
  /** Otro texto (Tricount, ticket…) leído con SharedReader. */
  | { kind: 'shared'; s: SharedEntry & { amount: number }; raw: string }
  | null

/** La primera línea hace de título de la notificación y el resto de texto, como en Android. */
function detect(text: string): Detected {
  const lines = text.replace(/\r/g, '').split('\n').map((l) => l.trim()).filter((l) => l !== '')
  if (lines.length === 0) return null
  const title = lines[0]
  const body = lines.length > 1 ? lines.slice(1).join('\n') : null
  const b = BizumParser.parse(title, body)
  if (b) return { kind: 'bizum', b }
  // La nómina de YouTube, antes que las devoluciones y los pagos (mismo orden que en Android).
  if (!PaymentParser.looksLikeEmail(title, body)) {
    const full = [title, body].filter((x): x is string => x != null).join(' ')
    const amount = PaymentParser.firstAmount(full)
    if (amount != null && YouTubeIncome.matches(full, amount, todayDate())) return { kind: 'youtube', amount, raw: text.trim() }
  }
  // Una devolución del banco o de la cartera: se apunta como ingreso.
  if (!PaymentParser.looksLikeEmail(title, body)) {
    const r = PaymentParser.parseRefund(title, body)
    if (r) return { kind: 'refund', p: r }
  }
  // Aviso del banco (con "pago", "compra"…). Si no, como el de una cartera ("Comercio" + "12,50 € con Visa").
  const p = PaymentParser.parse(title, body, false) ?? (lines.length >= 2 ? PaymentParser.parse(title, body, true) : null)
  if (p) return { kind: 'card', p }
  // Cualquier otro texto: un gasto de Tricount, el texto de un ticket (muchas líneas)…
  const s = SharedReader.read(text, todayDate(), lines.length >= 5 ? 'ticket' : 'texto')
  if (s && s.amount != null && s.amount > 0) return { kind: 'shared', s: { ...s, amount: s.amount }, raw: text.trim() }
  return null
}

export function PastePaymentSheet({ route, onClose }: P<'pastePayment'>) {
  const nav = useNav()
  const settings = useSettings()
  const categories = useDB((s) => s.categories)
  const accounts = useDB((s) => s.accounts)
  const expenses = useDB((s) => s.expenses)
  const money = useMoney()
  const defAcc = useDefaultAccountId()
  const sym = useCurrencySymbol()
  const incomes = useDB((s) => s.incomes)
  const [text, setText] = useState(route.text ?? '')
  const [canPaste] = useState(() => typeof navigator !== 'undefined' && !!navigator.clipboard?.readText)
  const found = useMemo(() => detect(text), [text])

  // Lo que se va a apuntar (editable): se rellena con lo detectado, con las mismas reglas que PaymentRecorder.
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [tag, setTag] = useState<SpendTag>('OTHER')
  const [categoryId, setCategoryId] = useState(0)
  const [accountId, setAccountId] = useState<number | null>(defAcc)
  useEffect(() => {
    if (!found) return
    let n: string, t: SpendTag, a: number
    if (found.kind === 'bizum') {
      const b = found.b
      const who = b.person ?? 'alguien'
      n = (b.incoming ? `Bizum de ${who}` : `Bizum a ${who}`) + (b.concept ? ` · ${b.concept}` : '')
      t = (b.concept ? Classifier.guess(b.concept) : null) ?? Classifier.classify(n, getState().expenses)
      a = b.amount
    } else if (found.kind === 'youtube') {
      n = YouTubeIncome.source(getState().incomeSources)?.name ?? 'YouTube'
      t = 'OTHER'
      a = found.amount
    } else if (found.kind === 'refund') {
      n = PaymentRecorder.refundNote(found.p)
      t = 'OTHER'
      a = found.p.amount
    } else if (found.kind === 'shared') {
      n = found.s.note
      t = Classifier.classify(n, getState().expenses)
      a = found.s.amount
    } else {
      n = found.p.merchant ?? 'Pago con tarjeta'
      t = Classifier.classify(n, getState().expenses)
      a = found.p.amount
    }
    const cats = getState().categories
    setNote(n); setTag(t); setAmount(editable(a))
    setCategoryId(Classifier.bucketFor(t, cats) ?? cats.find((c) => !c.isSavings)?.id ?? cats[0]?.id ?? 0)
  }, [found])

  const raw = found ? (found.kind === 'bizum' ? found.b.raw : found.kind === 'shared' || found.kind === 'youtube' ? found.raw : found.p.raw) : ''
  const refund = found?.kind === 'refund'
  const youtube = found?.kind === 'youtube'
  const incoming = (found?.kind === 'bizum' && found.b.incoming) || (found?.kind === 'shared' && found.s.income) || refund || youtube
  const otherCurrency = (found?.kind === 'card' || found?.kind === 'refund') && found.p.currency.toUpperCase() !== (settings.currency || 'EUR').toUpperCase() ? found.p.currency : null
  const ignored = found != null && found.kind !== 'shared' && found.kind !== 'youtube' && settings.ignoredPayments.includes(PaymentParser.signature(raw))
  const value = parseAmount(amount)
  // Mismo importe apuntado desde un aviso hace menos de 3 minutos: probablemente ya está.
  const duplicate = value != null && !incoming && expenses.some((e) => e.fromCard && Math.abs(e.amount - value) < 0.005 && Date.now() - e.createdAt < 3 * 60_000)
  // La misma devolución ya apuntada hace poco (PaymentRecorder.recordRefund no la repite).
  const refundRepeated = found?.kind === 'refund' && value != null && PaymentRecorder.refundDuplicate(incomes, { ...found.p, amount: value }, Date.now())
  // El cargo de un recibo que la app ya descontó sola (mismo importe, últimos 3 días): no se apunta otra vez.
  const billCharged = found?.kind === 'card' && value != null && PaymentRecorder.billAlreadyCharged(expenses, value, todayDate())
  const [anyway, setAnyway] = useState(false)
  const skip = (billCharged && !anyway) || refundRepeated

  const save = () => {
    if (!found || value == null) return
    if (skip) { onClose(); return }
    const sourceApp = found.kind === 'bizum' ? 'Aviso pegado · Bizum' : found.kind === 'shared' ? 'Texto pegado' : 'Aviso pegado'
    const day = found.kind === 'shared' ? toEpochDay(found.s.day) : todayEpoch()
    if (found.kind === 'youtube') {
      // PaymentRecorder.recordYouTube: ingreso enlazado a la fuente de YouTube, una vez al mes.
      toast(db.recordYouTube(value) ? 'Nómina de YouTube apuntada' : 'La nómina de YouTube de este mes ya estaba apuntada')
    } else if (found.kind === 'refund') {
      // Como PaymentRecorder.recordRefund: ingreso "Devolución · Comercio", con el importe y la cuenta revisados.
      if (db.recordRefund({ ...found.p, amount: value }, accountId)) toast('Devolución apuntada')
    } else if (incoming) {
      db.saveIncome({ sourceId: null, amount: value, note: note.trim() || 'Ingreso', epochDay: day, accountId, createdAt: Date.now() })
      toast('Ingreso apuntado')
    } else {
      db.saveExpense({
        categoryId, amount: value, note: note.trim() || 'Pago con tarjeta', epochDay: day, accountId,
        fromCard: found.kind !== 'shared', sourceApp, createdAt: Date.now(), tag, rawText: raw.slice(0, 300),
      })
      toast('Gasto apuntado')
      // Si pasa del umbral de Ajustes, el aviso "Gasto grande" (en Android, una notificación).
      db.checkLargeExpense(value, note.trim() || 'Pago con tarjeta', tag, (v) => formatMoney(v, settings.currency || 'EUR'))
    }
    onClose()
  }

  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText()
      if (t) setText(t)
      else toast('El portapapeles está vacío')
    } catch {
      toast('No se pudo leer el portapapeles: mantén pulsado el cuadro y elige Pegar')
    }
  }

  return (
    <FormSheet
      title="Pegar aviso del banco"
      onClose={onClose}
      primary={found ? (skip ? 'Cerrar' : refund ? 'Apuntar devolución' : incoming ? 'Apuntar ingreso' : 'Apuntar gasto') : null}
      onPrimary={save}
      primaryEnabled={found != null && (skip || (value != null && value > 0 && otherCurrency == null && (incoming || categories.some((c) => c.id === categoryId))))}
    >
      <div className="sh-text">En iPhone la app no puede leer tus notificaciones. Copia el texto del aviso de tu banco (un pago con tarjeta, un Bizum o una devolución), un gasto de Tricount o el texto de un ticket y pégalo aquí: saco el importe y el comercio.</div>
      {canPaste && (
        <button type="button" className="sh-choice" style={{ alignSelf: 'flex-start' }} onClick={() => void paste()}>
          <Icon name="paste" size={16} /><span>Pegar del portapapeles</span>
        </button>
      )}
      <textarea
        className="sh-textarea"
        aria-label="Texto del aviso"
        placeholder={'Santander\nPago con tarjeta de 23,45 € en MERCADONA'}
        value={text}
        rows={4}
        onChange={(e) => setText(e.target.value)}
      />

      {text.trim() !== '' && !found && (
        <div className="sh-box col" style={{ gap: 8 }}>
          <div className="sh-row" style={{ gap: 8 }}>
            <Icon name="info" style={{ color: 'var(--loss)' }} />
            <div className="sh-strong">No he encontrado ningún pago</div>
          </div>
          <div className="sh-text small">No he encontrado el importe: el texto tiene que incluirlo (por ejemplo 12,50 €). Los avisos de saldo o de código de seguridad no son pagos.</div>
          <button type="button" className="sh-link" onClick={() => nav.edit({ name: 'expense' })}>Apuntarlo a mano</button>
        </div>
      )}

      {found && (
        <>
          <div className="sh-box sh-mint sh-row">
            <Icon name={found.kind === 'bizum' ? 'swap' : found.kind === 'refund' ? 'replay' : found.kind === 'shared' ? 'receipt' : found.kind === 'youtube' ? 'payments' : 'creditCard'} style={{ color: 'var(--gain)', flexShrink: 0 }} />
            <div className="grow sh-text small ink">
              {found.kind === 'bizum'
                ? `${found.b.incoming ? 'Bizum recibido' : 'Bizum enviado'} de ${money.fmt(found.b.amount)}${found.b.person ? (found.b.incoming ? ` de ${found.b.person}` : ` a ${found.b.person}`) : ''}`
                : found.kind === 'youtube'
                  ? `Nómina de YouTube de ${money.fmt(found.amount)}`
                  : found.kind === 'refund'
                  ? `Devolución de ${money.fmt(found.p.amount)}${found.p.merchant ? ` de ${Merchants.clean(found.p.merchant)}` : ''}`
                  : found.kind === 'shared'
                    ? `${found.s.income ? 'Ingreso' : found.s.from === 'ticket' ? 'Ticket' : 'Gasto'} de ${money.fmt(found.s.amount)}${found.s.note ? ` · ${found.s.note}` : ''}. Revisa que esté bien y guárdalo`
                    : `Pago de ${money.fmt(found.p.amount)}${found.p.merchant ? ` en ${Merchants.clean(found.p.merchant)}` : ''}`}
            </div>
          </div>
          {billCharged && (
            <div className="sh-box col" style={{ gap: 4 }}>
              <div className="sh-text small ink">Parece el cargo de un gasto fijo que la app ya descontó sola estos días: no lo apunto otra vez.</div>
              <button type="button" className="sh-link" onClick={() => setAnyway((v) => !v)}>{anyway ? 'No apuntarlo' : 'Apuntarlo igualmente'}</button>
            </div>
          )}
          {refundRepeated && <div className="sh-text small sh-loss">Esa devolución ya está apuntada: no la repito.</div>}
          {otherCurrency && <div className="sh-text small sh-loss">El aviso está en {otherCurrency} y tu app usa {settings.currency}: no lo apunto (igual que en Android).</div>}
          {ignored && <div className="sh-text small sh-loss">Marcaste un aviso como este como "no era un pago". Si lo apuntas, se guardará igualmente.</div>}
          {duplicate && <div className="sh-text small sh-loss">Ya apuntaste un pago de este importe hace un momento: revisa que no esté repetido.</div>}
          <AmountField label="Importe" value={amount} onChange={setAmount} suffix={sym} />
          {!refund && !youtube && <TextField label="Descripción" value={note} onChange={setNote} />}
          {!incoming && (
            <>
              <FieldLabel>Tipo de gasto</FieldLabel>
              <TagPicker selected={tag} onSelect={(t) => { setTag(t); const b = Classifier.bucketFor(t, categories); if (b != null) setCategoryId(b) }} />
              <FieldLabel>Parte del reparto</FieldLabel>
              <CategoryChoices categories={categories} value={categoryId} onChange={setCategoryId} />
            </>
          )}
          <FieldLabel>{incoming ? 'Entra en' : 'Sale de'}</FieldLabel>
          <AccountChoices accounts={accounts} value={accountId} onChange={setAccountId} none={incoming ? 'No sumar a ninguna' : 'No descontar'} />
        </>
      )}
    </FormSheet>
  )
}
