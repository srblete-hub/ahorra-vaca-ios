// Bandeja de avisos (InboxScreen de OriginUi.kt) y "Aprende" (LearnScreen): lecciones de 1 minuto con su pregunta.
import { useMemo, useState } from 'react'
import { db, useSettings } from '../../../data/store'
import { MONTHS_SHORT } from '../../../data/dates'
import { Lessons, Notices } from '../../../domain'
import { Overlay } from '../../components'
import { Icon } from '../../icons'
import { useNav, type OverlayRoute } from '../../nav'
import './origin.css'

/** "5 dic · 14:30" (d MMM · HH:mm, sin el punto del mes). */
function noticeTime(ms: number): string {
  const d = new Date(ms)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} · ${two(d.getHours())}:${two(d.getMinutes())}`
}

export function InboxScreen(_: { route: OverlayRoute }) {
  const nav = useNav()
  const settings = useSettings()
  const notices = useMemo(() => Notices.parse(settings.noticesRaw ?? ''), [settings.noticesRaw])
  return (
    <Overlay
      title="Avisos"
      onClose={nav.back}
      actions={notices.length > 0 ? <button type="button" className="og-text-btn og-head-btn" onClick={() => db.clearNotices()}>Borrar</button> : undefined}
    >
      {notices.length === 0 ? (
        <div className="og-inbox-empty">
          <Icon name="notificationsNone" size={48} />
          <div style={{ fontSize: 16, marginTop: 12 }}>No hay avisos todavía</div>
          <div style={{ fontSize: 13 }}>Aquí quedan los avisos de cobros, límites, gastos grandes y resúmenes.</div>
        </div>
      ) : (
        <div className="col" style={{ gap: 12 }}>
          {notices.map((n, i) => (
            <div key={`${n.at}-${i}`} className="og-card og-notice">
              <div className="tiny muted">{noticeTime(n.at)}</div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>{n.title}</div>
              {n.text.trim() !== '' && <div className="small muted" style={{ lineHeight: '20px' }}>{n.text}</div>}
            </div>
          ))}
        </div>
      )}
    </Overlay>
  )
}

export function LearnScreen(_: { route: OverlayRoute }) {
  const nav = useNav()
  const settings = useSettings()
  const done = useMemo(() => new Set(settings.lessonsDone ?? []), [settings.lessonsDone])
  const [open, setOpen] = useState<string | null>(null)
  const [answer, setAnswer] = useState(-1)
  return (
    <Overlay title="Aprende" onClose={nav.back}>
      <div className="og-learn-intro">
        <Icon name="waterDrop" size={24} />
        <span>Lecciones de 1 minuto. Acierta la pregunta y la vaca te da leche. Llevas {done.size} de {Lessons.ALL.length}.</span>
      </div>
      <div className="col" style={{ gap: 12 }}>
        {Lessons.ALL.map((l) => {
          const isDone = done.has(l.id)
          const isOpen = open === l.id
          return (
            <div key={l.id} className="og-card og-lesson">
              <button type="button" className="og-lesson-head" aria-expanded={isOpen} onClick={() => { setOpen(isOpen ? null : l.id); setAnswer(-1) }}>
                <span className="grow" style={{ fontSize: 17, fontWeight: 600, textAlign: 'left' }}>{l.title}</span>
                <span style={{ fontSize: 13, fontWeight: 700, color: isDone ? 'var(--gain)' : 'var(--prado)', flexShrink: 0 }}>{isDone ? '✓ Hecha' : `+${l.litres} l`}</span>
              </button>
              {isOpen && (
                <>
                  {l.body.map((t, i) => <div key={i} style={{ fontSize: 15, lineHeight: '22px' }}>{t}</div>)}
                  <div style={{ fontSize: 15, fontWeight: 600 }}>{l.question}</div>
                  {l.options.map((o, i) => {
                    const chosen = answer === i
                    const right = i === l.correct
                    const bg = chosen && right ? 'color-mix(in srgb, var(--gain) 20%, transparent)' : chosen ? 'color-mix(in srgb, var(--loss) 15%, transparent)' : 'var(--bg)'
                    return (
                      <button key={i} type="button" className="og-option" style={{ background: bg }} onClick={() => { setAnswer(i); if (right) db.completeLesson(l) }}>{o}</button>
                    )
                  })}
                  {answer >= 0 && (
                    <div className="small" style={{ fontWeight: 600, color: answer === l.correct ? 'var(--gain)' : 'var(--loss)' }}>
                      {answer === l.correct ? '¡Bien!' : 'Casi: prueba otra vez'}
                    </div>
                  )}
                </>
              )}
            </div>
          )
        })}
      </div>
    </Overlay>
  )
}
