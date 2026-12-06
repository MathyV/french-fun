// How the XP bonuses are shown: the discovery bonus of each exercise of a proefwerk and the Dutch texts of the
// multipliers. Pure, so it is unit tested. See docs/SESSION.md, section "XP and bonuses".
import type { PreparedExercise } from '../core/generators/index.ts'
import type { Day, ProefwerkProgress } from '../core/progress/index.ts'
import { discoveryMultipliers } from '../core/session/index.ts'
import type { Multiplier } from '../core/session/index.ts'

/** The discovery bonus of every exercise of the proefwerk on `today`, by exercise id. */
export function exerciseDiscovery(
  exercises: readonly Pick<PreparedExercise, 'exercise'>[],
  progress: Pick<ProefwerkProgress, 'exercises'>,
  today: Day,
): ReadonlyMap<string, Multiplier> {
  return discoveryMultipliers(
    exercises.map((prepared) => prepared.exercise.id),
    progress.exercises,
    today,
  )
}

/** The discovery bonus of one exercise; throws for an exercise the map does not know. */
export function discoveryOf(bonus: ReadonlyMap<string, Multiplier>, exerciseId: string): Multiplier {
  const multiplier = bonus.get(exerciseId)
  if (multiplier === undefined) throw new Error(`exercise "${exerciseId}" has no discovery bonus`)
  return multiplier
}

/** A multiplier as shown, with a Dutch decimal comma: ×1,5 or ×2. */
export function multiplierText(multiplier: Multiplier): string {
  return `×${String(multiplier).replace('.', ',')}`
}

/** The accessible text of a discovery bonus badge. */
export function discoveryLabel(multiplier: Multiplier): string {
  return multiplier === 2 ? 'Ontdekbonus: dubbele XP' : 'Ontdekbonus: anderhalve keer XP'
}

/** The accessible text of the combo indicator. */
export function comboLabel(multiplier: Multiplier): string {
  return `Combo: ${multiplier === 2 ? 'dubbele' : 'anderhalve keer'} XP`
}
