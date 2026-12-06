// The gender of a singular country, explained by the -e rule and its exceptions. Shared by the preposition engine
// (en / au) and the article engine (la / le), so both explain the gender of a country with the same rule ids.
import type { Country } from '../content/schema.ts'
import { step } from './derivation.ts'
import type { DerivationStep } from './derivation.ts'
import { PREPOSITION_RULES } from './preposition-rules.ts'
import type { Gender } from './subject.ts'

export type CountryGenderRuleId = typeof PREPOSITION_RULES.countryGenderE | typeof PREPOSITION_RULES.countryGenderExceptions

export interface CountryGenderFlips {
  /** Reverse the prediction of the -e rule. */
  e: boolean
  /** Ignore the stored gender of an exception, so the prediction stays. Throws for a country that is no exception. */
  exception: boolean
}

/** The gender used for the country after the flips, with the two steps that explain it. */
export function countryGender(country: Country, flip: CountryGenderFlips): { gender: Gender; steps: DerivationStep<CountryGenderRuleId>[] } {
  const name = country.fr
  const ending = name.slice(-1).toLowerCase()
  const rulePrediction: Gender = ending === 'e' ? 'f' : 'm'
  const predicted: Gender = flip.e ? otherGender(rulePrediction) : rulePrediction
  const steps: DerivationStep<CountryGenderRuleId>[] = [
    step(PREPOSITION_RULES.countryGenderE, 'place', name, predicted, !flip.e, ending === 'e' ? 'ending-e' : 'other-ending', flip.e, {
      ending,
    }),
  ]

  const exception = country.gender !== rulePrediction
  if (flip.exception && !exception) {
    throw new Error(`rule "${PREPOSITION_RULES.countryGenderExceptions}" cannot be flipped for ${country.id}: it follows the -e rule`)
  }
  const applied = exception && !flip.exception
  const gender = applied ? country.gender : predicted
  steps.push(
    step(PREPOSITION_RULES.countryGenderExceptions, 'place', predicted, gender, applied, 'vocab-data', flip.exception, {
      gender: country.gender,
    }),
  )
  return { gender, steps }
}

export function otherGender(gender: Gender): Gender {
  return gender === 'f' ? 'm' : 'f'
}
