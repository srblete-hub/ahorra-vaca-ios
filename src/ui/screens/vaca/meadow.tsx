// El cielo y la colina del prado (MeadowScene de PetGameUi.kt): cambian con la salud de la vaca y la hora.
// Sol o luna con cielo despejado, más nubes y más grises cuanto peor está, lluvia si está débil o desmayada,
// estrellas de noche (21:00–7:00) y flores si está bien. Nubes (40 s) y lluvia (0,9 s) con CSS.
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { PetState } from '../../../domain'

const GLOOM: Record<PetState, number> = { HAPPY: 0, OK: 0.2, LOW: 0.45, WEAK: 0.7, FAINTED: 0.9 }

/** lerp() de Compose entre dos colores #RRGGBB. */
function lerp(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16))
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16))
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('')
}

export function MeadowScene({ state }: { state: PetState }) {
  const ref = useRef<HTMLDivElement>(null)
  const [[W, H], setSize] = useState<[number, number]>([390, 800])
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => setSize([el.clientWidth || 390, el.clientHeight || 800])
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const [hour] = useState(() => new Date().getHours())
  const night = hour >= 21 || hour < 7
  const gloom = GLOOM[state]
  const skyTop = lerp(night ? '#1B1F4A' : '#7FB8FF', '#4B4F63', gloom)
  const skyBottom = lerp(night ? '#3A3F7A' : '#DCEBFF', '#8A8FA0', gloom)
  const grassA = lerp('#8ED06A', '#6E7F66', gloom)
  const grassB = lerp('#6FBF52', '#59695A', gloom)
  const cloudColor = lerp('#FFFFFF', '#9EA3B0', gloom)
  const clouds = 2 + Math.trunc(gloom * 6)
  const rain = state === 'WEAK' || state === 'FAINTED'
  const drops = state === 'FAINTED' ? 90 : 50
  const rainH = H * 0.75
  const sun = { x: W * 0.82, y: H * 0.34 }
  return (
    <div ref={ref} className="vc-meadow" aria-hidden="true" style={{ background: `linear-gradient(180deg, ${skyTop}, ${skyBottom})` }}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        {night && Array.from({ length: 40 }, (_, i) => (
          <circle key={i} cx={((i * 97) % 100) / 100 * W} cy={((i * 53) % 60) / 100 * H} r={1.5 + (i % 2)} fill="#FFFFFF" fillOpacity={0.3 + (i % 3) * 0.2} />
        ))}
        {/* Sol o luna (con cielo despejado). */}
        {gloom < 0.5 && (night ? (
          <>
            <circle cx={sun.x} cy={sun.y} r="40" fill="#F4F1DE" />
            <circle cx={sun.x + 16} cy={sun.y - 10} r="34" fill={skyTop} />
          </>
        ) : (
          <>
            <circle cx={sun.x} cy={sun.y} r="90" fill="#FFE9A8" fillOpacity="0.33" />
            <circle cx={sun.x} cy={sun.y} r="52" fill="#FFD45C" />
          </>
        ))}
        {/* Nubes: más y más oscuras cuanto peor está la vaca. Cruzan de −0,2 a 1,1 del ancho y vuelven a empezar. */}
        {Array.from({ length: clouds }, (_, i) => {
          const w = W * (0.28 + (i % 3) * 0.06)
          const y = H * (0.12 + (i % 4) * 0.07)
          const speed = 0.5 + (i % 2) * 0.3
          const dur = (1.3 / speed) * 40
          const phase = ((i * 0.37) % 1.3) / 1.3
          const st = { ['--vc-from' as string]: `${-0.2 * W}px`, ['--vc-to' as string]: `${1.1 * W}px`, animationDuration: `${dur}s`, animationDelay: `${-phase * dur}s`, transform: `translateX(${(phase * 1.3 - 0.2) * W}px)` } as CSSProperties
          return (
            <g key={i} className="vc-cloud" style={st}>
              <ellipse cx={w / 2} cy={y + w * 0.16} rx={w / 2} ry={w * 0.16} fill={cloudColor} fillOpacity="0.9" />
              <ellipse cx={w * 0.2 + w * 0.275} cy={y - w * 0.14 + w * 0.18} rx={w * 0.275} ry={w * 0.18} fill={cloudColor} fillOpacity="0.9" />
            </g>
          )
        })}
        {/* Lluvia si está débil o desmayada. */}
        {rain && (
          <>
            <defs><clipPath id="vc-rain-clip"><rect x="0" y="0" width={W} height={rainH} /></clipPath></defs>
            <g clipPath="url(#vc-rain-clip)">
              <g className="vc-rain" style={{ ['--vc-rain' as string]: `${rainH}px` } as CSSProperties}>
                {[0, -rainH].map((off) => Array.from({ length: drops }, (_, i) => {
                  const x = ((i * 37) % 100) / 100 * W
                  const y = ((i * 61) % 100) / 100 * rainH + off
                  return <line key={`${off}-${i}`} x1={x} y1={y} x2={x - 6} y2={y + 22} stroke="#D6E4FF" strokeOpacity="0.6" strokeWidth="2.5" strokeLinecap="round" />
                }))}
              </g>
            </g>
          </>
        )}
        {/* Colinas. */}
        <path fill={grassB} d={`M0 ${H * 0.62} C${W * 0.3} ${H * 0.52} ${W * 0.6} ${H * 0.6} ${W} ${H * 0.55} L${W} ${H} L0 ${H} Z`} />
        <path fill={grassA} d={`M0 ${H * 0.7} C${W * 0.35} ${H * 0.62} ${W * 0.7} ${H * 0.68} ${W} ${H * 0.64} L${W} ${H} L0 ${H} Z`} />
        {/* Flores cuando está feliz. */}
        {(state === 'HAPPY' || state === 'OK') && Array.from({ length: 14 }, (_, i) => (
          <circle key={i} cx={((i * 71) % 100) / 100 * W} cy={H * (0.7 + ((i * 13) % 10) / 100)} r="5" fill={['#FFFFFF', '#FFD45C', '#FF9FC8'][i % 3]} />
        ))}
      </svg>
    </div>
  )
}
