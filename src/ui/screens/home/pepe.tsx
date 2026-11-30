// Pepe, el pastor: tarjeta de Inicio, chat a pantalla completa (PepeUi.kt) y "Pepe te recomienda" (StoryCards.kt).
// Sin IA: las respuestas salen de PepeBot (reglas fijas con tus datos).
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { PepeCtx, PepeTip } from '../../../domain'
import { Pepe, PepeBot } from '../../../domain'
import { Button, useMoney } from '../../components'
import { Icon } from '../../icons'
import { PepeAvatar, PillButton } from './shared'

/** Tarjeta de Inicio: Pepe te contesta aquí mismo con tus números. Si tiene algo que contarte (`tip`), lo dice en su bocadillo. */
export function PepeCard({ tip, onAsk }: { tip: string | null; onAsk: (q: string) => void }) {
  const [own, setOwn] = useState('')
  return (
    <div className="card">
      <div className="row" style={{ gap: 16, alignItems: 'flex-start' }}>
        <PepeAvatar size={64} title="Pepe, el pastor" />
        <div className="grow" style={{ minWidth: 0 }}>
          <div style={{ fontSize: 20, fontWeight: 600 }}>Pregúntale a Pepe</div>
          {tip != null ? (
            <button className="hm-bubble-chip hm-bubble-tip" onClick={() => onAsk('')}>
              <span className="hm-bubble-kicker">Pepe tiene algo que contarte</span>
              <span className="hm-clamp3">{tip}</span>
            </button>
          ) : (
            <div className="hm-bubble-chip">¿Te echo una mano con tus cuentas? Como con el rebaño: ni una oveja suelta.</div>
          )}
        </div>
      </div>
      <div className="hm-flow" style={{ marginTop: 16 }}>
        {Pepe.QUESTIONS.map((q) => <button key={q} className="hm-q-chip" onClick={() => onAsk(q)}>{q}</button>)}
      </div>
      <form className="col" style={{ marginTop: 16 }} onSubmit={(e) => { e.preventDefault(); if (own.trim()) { onAsk(own); setOwn('') } }}>
        <div className="field">
          <input aria-label="O pregúntale lo que quieras" placeholder="O pregúntale lo que quieras" value={own} onChange={(e) => setOwn(e.target.value)} enterKeyHint="send" />
        </div>
        <Button type="submit" disabled={!own.trim()}>Preguntar a Pepe</Button>
      </form>
      <div className="tiny muted" style={{ marginTop: 8 }}>Pepe te contesta aquí, con tus números. Gratis y sin salir de la app.</div>
    </div>
  )
}

interface PepeMsg { fromPepe: boolean; text: string }
/** La conversación se guarda mientras la app esté abierta (PepeChatState), con los consejos ya contados para no repetirlos. */
const chatState = { messages: [] as PepeMsg[], toldTips: new Set<string>() }

const EXTRA = ['¿Puedo gastarme 30 €?', '¿Cuánto gasto en comida?', 'Mis suscripciones']

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms))

/** Chat con Pepe a pantalla completa. */
export function PepeChat({ ctx, first, onClose }: { ctx: PepeCtx; first: string | null; onClose: () => void }) {
  const [msgs, setMsgs] = useState<PepeMsg[]>(() => [...chatState.messages])
  const [typing, setTyping] = useState(false)
  const [input, setInput] = useState('')
  const listRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const started = useRef(false)
  const alive = useRef(true)
  /** Cambia al montar y desmontar: lo que Pepe estaba escribiendo antes ya no se añade dos veces. */
  const gen = useRef(0)
  const typingRef = useRef(false)
  /** Lo que Pepe está "escribiendo": si cierras el chat antes, queda guardado para la próxima vez. */
  const pending = useRef<string[]>([])
  const ctxRef = useRef(ctx)
  ctxRef.current = ctx

  const push = (msg: PepeMsg) => {
    chatState.messages.push(msg)
    if (alive.current) setMsgs([...chatState.messages])
  }
  // Pepe "escribe" antes de contestar: más tiempo cuanto más larga es la respuesta (entre 1,2 y 2,8 s).
  const say = async (text: string) => {
    typingRef.current = true
    setTyping(true)
    pending.current.push(text)
    const g = gen.current
    await sleep(Math.min(2800, Math.max(1200, 900 + text.length * 12)))
    if (!alive.current || g !== gen.current) return
    pending.current.shift()
    typingRef.current = false
    setTyping(false)
    push({ fromPepe: true, text })
  }
  // Un consejo que Pepe manda por su cuenta, si tiene algo nuevo que contar.
  const nextTip = () => {
    const t = PepeBot.tips(ctxRef.current).find((x) => !chatState.toldTips.has(x)) ?? null
    if (t != null) chatState.toldTips.add(t)
    return t
  }
  const ask = (q: string): boolean => {
    if (!q.trim() || typingRef.current) return false
    push({ fromPepe: false, text: q.trim() })
    void say(PepeBot.answer(q, ctxRef.current))
    return true
  }

  useEffect(() => {
    alive.current = true
    gen.current++
    setTyping(false)
    setMsgs([...chatState.messages])
    return () => {
      alive.current = false
      gen.current++
      typingRef.current = false
      chatState.messages.push(...pending.current.map((text) => ({ fromPepe: true, text })))
      pending.current = []
    }
  }, [])

  useEffect(() => {
    if (started.current) return
    started.current = true
    void (async () => {
      if (chatState.messages.length === 0) await say(PepeBot.greeting(ctxRef.current.userName))
      if (!alive.current) return
      if (first != null && first.trim() !== '') {
        push({ fromPepe: false, text: first.trim() })
        await say(PepeBot.answer(first, ctxRef.current))
      } else {
        const t = nextTip()
        if (t != null) { await sleep(600); if (alive.current) await say(t) }
      }
    })()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Si dejas el chat abierto un rato sin escribir, Pepe a veces te cuenta algo más.
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (!alive.current || typingRef.current || !chatState.messages[chatState.messages.length - 1]?.fromPepe) return
      const t = nextTip()
      if (t != null) void say(t)
    }, 20_000)
    return () => window.clearTimeout(id)
  }, [msgs.length]) // eslint-disable-line react-hooks/exhaustive-deps

  // Con el teclado de iPhone abierto, el chat se ajusta a lo que queda visible.
  useEffect(() => {
    const vv = window.visualViewport
    const el = rootRef.current
    if (!vv || !el) return
    const fit = () => { el.style.height = `${vv.height}px`; el.style.top = `${vv.offsetTop}px` }
    fit()
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit) }
  }, [])

  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [msgs.length, typing])

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', h)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', h) }
  }, [onClose])

  const send = () => { if (ask(input)) setInput('') }

  return createPortal(
    <div ref={rootRef} className="hm-chat" role="dialog" aria-modal="true" aria-label="Pepe">
      <div className="hm-chat-head">
        <PepeAvatar size={48} />
        <div className="grow">
          <div style={{ fontSize: 18, fontWeight: 600 }}>Pepe</div>
          <div className="tiny muted">Tu pastor de las cuentas</div>
        </div>
        <button className="icon-btn filled" aria-label="Cerrar" onClick={onClose}><Icon name="close" /></button>
      </div>
      <div className="hm-chat-list" ref={listRef} aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={`hm-msg-row ${m.fromPepe ? '' : 'me'}`}>
            {m.fromPepe && <PepeAvatar size={32} />}
            <div className={`hm-msg ${m.fromPepe ? 'other' : 'me'}`}>{m.text}</div>
          </div>
        ))}
        {typing && (
          <div className="hm-msg-row">
            <PepeAvatar size={32} />
            <div className="hm-typing" role="status" aria-label="Pepe está escribiendo…"><i /><i /><i /></div>
          </div>
        )}
      </div>
      <div className="hm-chat-chips">
        {[...Pepe.QUESTIONS, ...EXTRA].map((q) => <button key={q} className="hm-chat-chip" onClick={() => ask(q)}>{q}</button>)}
      </div>
      <form className="hm-chat-input" onSubmit={(e) => { e.preventDefault(); send() }}>
        <textarea rows={1} placeholder="Escribe a Pepe…" aria-label="Escribe a Pepe" value={input} onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }} />
        <button type="submit" className={`hm-send ${input.trim() ? 'on' : ''}`} disabled={!input.trim()} aria-label="Enviar"><Icon name="send" /></button>
      </form>
    </div>,
    document.body,
  )
}

/** "Pepe te recomienda": pasar una cantidad segura al ahorro esta semana. */
export function PepeTipCard({ tip, onMove, onLater }: { tip: PepeTip; onMove: () => void; onLater: () => void }) {
  const m = useMoney()
  const amount = m.hidden ? m.fmt(tip.amount) : `${m.fmt(tip.amount).split(',')[0]} €`
  return (
    <div className="hm-paper-card">
      <div className="hm-spark"><PepeAvatar size={20} /> Pepe te recomienda</div>
      <div className="hm-serif" style={{ fontSize: 22, lineHeight: '28px', marginTop: 16 }}>{tip.text}</div>
      <div className="row" style={{ gap: 8, marginTop: 16 }}>
        <PillButton dark onClick={onMove}>Pasar {amount}</PillButton>
        <PillButton onClick={onLater}>Ahora no</PillButton>
      </div>
    </div>
  )
}
