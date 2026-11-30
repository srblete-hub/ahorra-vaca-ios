// La edad financiera en pequeño, debajo de Pepe en Inicio (FinancialAgeMini de GoalAgeScreens.kt).
import { useId, useState } from 'react'
import type { FinancialAge } from '../../../domain'
import { fixed } from '../../../domain/kt'
import { Button, Sheet } from '../../components'
import { Icon } from '../../icons'

const AMBER = '#FFB020'
const years = (v: number) => fixed(Math.abs(v), 1)

/** Tarjeta pequeña de la edad financiera (más edad = mejor). */
export function FinancialAgeMini({ age, onClick }: { age: FinancialAge | null; onClick: () => void }) {
  const [info, setInfo] = useState(false)
  const status: [string, boolean] = !age ? ['', true] : age.difference >= 1 ? ['Buena', true] : age.difference > -1 ? ['Normal', true] : ['Mejorable', false]
  return (
    <div className="hm-age" role="button" onClick={onClick}>
      <div className="row">
        <div className="grow">
          <div className="hm-age-kicker">Edad financiera</div>
          {age == null ? (
            <>
              <div style={{ fontSize: 20, fontWeight: 600 }}>¿Cuántos años tiene tu dinero?</div>
              <div className="small" style={{ opacity: 0.7 }}>Descúbrelo según tus hábitos y tu ahorro</div>
            </>
          ) : (
            <>
              <div className="num" style={{ fontSize: 32, fontWeight: 700 }}>{fixed(age.age, 1)}</div>
              <div className="small" style={{ color: age.difference >= 0 ? '#34E08A' : AMBER }}>
                {years(age.difference)} años {age.difference >= 0 ? 'por delante' : 'por detrás'} de tu edad
              </div>
            </>
          )}
        </div>
        {age ? <AgeOrb mature={age.difference >= 0} size={96} /> : <Icon name="chevronRight" />}
      </div>
      {age && (
        <div className="hm-age-status" onClick={(e) => e.stopPropagation()}>
          <span className="grow" style={{ fontWeight: 500 }}>Estado</span>
          <span className="hm-age-pill" style={{ color: status[1] ? '#2E6B3F' : '#C2415C' }}>{status[0]}</span>
          <button className="hm-info-btn" aria-label="Qué significa" onClick={() => setInfo(true)}><Icon name="info" /></button>
        </div>
      )}
      {info && age && (
        <div onClick={(e) => e.stopPropagation()}>
          <Sheet title="Tu edad financiera" onClose={() => setInfo(false)}>
            <div className="col" style={{ gap: 12 }}>
              <div>Mide lo maduras que están tus finanzas frente a tu edad real. Más edad es mejor: significa que ahorras, tienes colchón y no dependes de deudas.</div>
              <div className="small muted">Buena: más de 1 año por delante. Normal: en torno a tu edad. Mejorable: más de 1 año por detrás.</div>
              {age.factors.map((f) => (
                <div key={f.name} className="row small">
                  <span className="grow">{f.name}</span>
                  <span style={{ fontWeight: 600, color: f.years >= 0 ? 'var(--gain)' : 'var(--loss)' }}>{(f.years >= 0 ? '+' : '') + fixed(f.years, 1)} años</span>
                </div>
              ))}
              <Button onClick={() => setInfo(false)}>Entendido</Button>
            </div>
          </Sheet>
        </div>
      )}
    </div>
  )
}

/** Orbe luminoso con chispas: verde si tus finanzas van por delante, dorado si van por detrás. */
function AgeOrb({ mature, size }: { mature: boolean; size: number }) {
  const id = useId().replace(/:/g, '')
  const base = mature ? '#34E08A' : AMBER
  const sparks = Array.from({ length: 40 }, (_, i) => {
    const a = (((i * 73) % 100) / 100) * Math.PI * 2
    const d = (0.55 + 0.45 * (((i * 37 + 11) % 100) / 100)) * 40
    const s = ((i * 53) % 10) / 10
    return { x: 50 + Math.cos(a) * d, y: 50 + Math.sin(a) * d, r: 0.5 + 1.2 * s, o: 0.35 + 0.6 * s }
  })
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ flexShrink: 0 }}>
      <defs>
        <radialGradient id={`g${id}`}>
          <stop offset="0" stopColor="#000" /><stop offset="0.45" stopColor="#0E0A02" />
          <stop offset="0.8" stopColor={base} stopOpacity="0.55" /><stop offset="1" stopColor={base} />
        </radialGradient>
        <radialGradient id={`h${id}`}><stop offset="0.6" stopColor={base} stopOpacity="0.35" /><stop offset="1" stopColor={base} stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx="50" cy="50" r="50" fill={`url(#h${id})`} />
      <g className="hm-orb-spin">
        <ellipse cx="50" cy="50" rx="44" ry="41" fill={`url(#g${id})`} />
        {sparks.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.r} fill="#FFF4D6" opacity={p.o} />)}
      </g>
    </svg>
  )
}
