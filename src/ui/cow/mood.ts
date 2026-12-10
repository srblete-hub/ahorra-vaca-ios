// La cara y la postura de la vaca según su salud (moodFor de VacaHero.kt y poseFor de VacaBody.kt).
import type { PetState } from '../../domain'
import type { CowFace, CowPosture } from './geom'

/** Desmayada → ojos en cruz; débil o pachucha → cansada; si hoy te has pasado → mosqueada; feliz o normal. */
export function faceFor(state: PetState, overToday = false): CowFace {
  if (state === 'FAINTED') return 'FAINTED'
  if (state === 'WEAK' || state === 'LOW') return 'TIRED'
  return overToday ? 'GRUMPY' : state === 'HAPPY' ? 'HAPPY' : 'NEUTRAL'
}

/** Tumbada si se ha desmayado, cabeza gacha si está pachucha, de pie si está bien. */
export function postureFor(state: PetState): CowPosture {
  if (state === 'FAINTED') return 'LYING'
  if (state === 'WEAK' || state === 'LOW') return 'HEAD_DOWN'
  return 'STANDING'
}
