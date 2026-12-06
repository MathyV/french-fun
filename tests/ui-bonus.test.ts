import { describe, expect, it } from 'vitest'
import { comboLabel, discoveryLabel, discoveryOf, exerciseDiscovery, multiplierText } from '../src/ui/bonus.ts'
import { EMPTY_PROGRESS, exercise } from './support/session-items.ts'

describe('bonus texts', () => {
  it('writes multipliers with a Dutch decimal comma', () => {
    expect([1.5, 2].map((multiplier) => multiplierText(multiplier as 1.5 | 2))).toEqual(['×1,5', '×2'])
  })

  it('names the bonus for screen readers', () => {
    expect(discoveryLabel(2)).toBe('Ontdekbonus: dubbele XP')
    expect(discoveryLabel(1.5)).toBe('Ontdekbonus: anderhalve keer XP')
    expect(comboLabel(1.5)).toBe('Combo: anderhalve keer XP')
  })
})

describe('exerciseDiscovery', () => {
  const exercises = [
    { exercise: { ...exercise(['type']), id: 'nieuw' } },
    { exercise: { ...exercise(['type']), id: 'oud' } },
    { exercise: { ...exercise(['type']), id: 'vandaag' } },
  ]

  it('gives each exercise of the proefwerk its discovery bonus', () => {
    const progress = {
      ...EMPTY_PROGRESS,
      exercises: { oud: { plays: 2, last: '2026-11-01', typed: [] }, vandaag: { plays: 1, last: '2026-12-06', typed: [] } },
    }
    const bonus = exerciseDiscovery(exercises, progress, '2026-12-06')
    expect(['nieuw', 'oud', 'vandaag'].map((id) => discoveryOf(bonus, id))).toEqual([2, 1.5, 1])
    expect(() => discoveryOf(bonus, 'onbekend')).toThrow(/onbekend/)
  })
})
