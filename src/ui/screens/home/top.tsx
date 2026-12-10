// Lo de arriba de Inicio sobre el cielo (VacaHero.kt, Android e44e4e2): el saludo con la frase del día,
// las tarjetas de racha y leche, y la de movimientos por revisar (ReviewCard de OriginUi.kt).
import { Avatar } from '../../components'
import { Icon } from '../../icons'
import { CowHead, type CowFace } from '../../cow'

/** "Hola, (avatar) Pablo ·" y la frase del día debajo, en serif grande y con el nombre en cursiva (HomeGreeting). */
export function HomeGreeting({ greeting, name, line }: { greeting: string; name: string; line: string }) {
  const n = name.trim()
  return (
    <span className="hm-greet">
      {greeting},{' '}
      {n ? (
        <>
          <span className="hm-greet-avatar" aria-hidden="true"><Avatar size={28} /></span>{' '}
          <em>{n}</em> ·<br />
        </>
      ) : <br />}
      {line}
    </span>
  )
}

/** Las dos tarjetas de arriba: tu racha (la vaca pone cara según cómo vas) y los litros de leche (HomeHeroCards). */
export function HomeHeroCards({ streakDays, face, litres, onStreak, onLitres }: {
  streakDays: number; face: CowFace; litres: number; onStreak: () => void; onLitres: () => void
}) {
  return (
    <div className="hm-hero-cards">
      <button type="button" className="hm-streak-card" aria-label="Tu racha" onClick={onStreak}>
        <CowHead face={face} className="hm-streak-cow" />
        <span className="hm-streak-pill">
          <Icon name="fire" size={16} />
          {streakDays} {streakDays === 1 ? 'día' : 'días'}
        </span>
      </button>
      <button type="button" className="hm-milk-card" aria-label="Tu leche" onClick={onLitres}>
        <CowHead face="HAPPY" milk className="hm-milk-cow" />
        <span className="hm-milk-pill">
          <span className="hm-drop"><Icon name="waterDrop" size={12} /></span>
          {litres} l
        </span>
      </button>
    </div>
  )
}

/** "3 movimientos nuevos por revisar · Comprueba que la categoría está bien" (ReviewCard). */
export function ReviewCard({ count, onOpen }: { count: number; onOpen: () => void }) {
  return (
    <button type="button" className="hm-review" onClick={onOpen}>
      <span className="hm-review-num">{count}</span>
      <span className="grow" style={{ textAlign: 'left' }}>
        <span className="hm-review-t">{count === 1 ? '1 movimiento nuevo por revisar' : `${count} movimientos nuevos por revisar`}</span>
        <span className="hm-review-s">Comprueba que la categoría está bien</span>
      </span>
    </button>
  )
}
