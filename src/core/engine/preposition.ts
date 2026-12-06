// Preposition engine: the preposition before a country, city or village for going to or being in (à, en, au,
// aux) and for coming from (de, d', du, des), together with the derivation that produced it. Gender and number
// come from vocab.json. A caller can flip single rules to get the plausible wrong prepositions a student may
// write, which is how the answer checker diagnoses mistakes. See docs/ENGINE.md.
import type { City, Country, VocabItem } from '../content/schema.ts'
import { joinParts, step } from './derivation.ts'
import type { DerivationStep, Part } from './derivation.ts'
import type { Gender } from './subject.ts'
import { PREPOSITION_FLIPPABLE_RULES, PREPOSITION_RULES } from './preposition-rules.ts'
import type { PrepositionRuleId } from './preposition-rules.ts'
import { allowsElision, initialSound } from './sound.ts'
import type { InitialSound } from './sound.ts'

/** `to`: going to or being in a place (je vais en Belgique, j'habite à Paris). `from`: coming from it. */
export const PLACE_DIRECTIONS = ['to', 'from'] as const
export type PlaceDirection = (typeof PLACE_DIRECTIONS)[number]

export interface PlacePrepositionRequest {
  /** A `country` or `city` item from vocab.json; any other item throws. */
  place: VocabItem
  direction: PlaceDirection
  /** Rules whose decision is reversed, to build a plausible wrong form. Each must occur in the derivation. */
  flip?: readonly PrepositionRuleId[]
}

export interface PlacePreposition {
  placeId: string
  pos: 'country' | 'city'
  direction: PlaceDirection
  /** The preposition alone, as it fills a gap before the place name: `en`, `au`, `aux`, `à`, `de`, `d'`, `du`, `des`. */
  text: string
  /** The preposition with the place name: `en Belgique`, `d'Italie`, `aux Pays-Bas`. */
  phrase: string
  /** The preposition and the place name, roles `preposition` and `place`. */
  parts: readonly Part[]
  /** The rule applications that produced the preposition, in order. */
  steps: readonly DerivationStep<PrepositionRuleId>[]
  /** Other prepositions that are also correct; each place modelled has one correct form, so this is empty. */
  alternatives: readonly string[]
  /** The rules flipped on request; empty for the correct answer. */
  flipped: readonly PrepositionRuleId[]
}

export interface PlacePrepositionVariant {
  /** The flipped rule. */
  rule: PrepositionRuleId
  /** The preposition with only this rule's decision reversed. */
  preposition: PlacePreposition
}

const R = PREPOSITION_RULES

/** A place name that starts with an article (Le Havre, La Haye), which this engine does not derive. */
const ARTICLE = /^(le|la|les)\s|^l'/i

/**
 * The preposition before a country or city for the given direction. Throws on invalid input instead of guessing.
 */
export function placePreposition(request: PlacePrepositionRequest): PlacePreposition {
  return build(request)
}

/**
 * For every flippable rule in the derivation of the correct answer, the answer with that one rule reversed.
 * Variants equal to the correct answer are left out. When several rules give the same wrong preposition, only the
 * rule whose step comes last in the derivation is kept, because it is the most specific diagnosis (de Brésil:
 * the missing contraction de + le, not the country taken for a city). Variants are in derivation order.
 */
export function placePrepositionVariants(request: PlacePrepositionRequest): PlacePrepositionVariant[] {
  if (request.flip !== undefined && request.flip.length > 0) {
    throw new Error('placePrepositionVariants starts from the correct answer; pass a request without flip')
  }
  const correct = build(request)
  const rules = [...new Set(correct.steps.filter(canFlip).map((s) => s.rule))]
  const variants: PlacePrepositionVariant[] = []
  for (const rule of rules) {
    const preposition = build({ ...request, flip: [rule] })
    if (preposition.text !== correct.text && !correct.alternatives.includes(preposition.text)) {
      variants.push({ rule, preposition })
    }
  }
  return variants.filter((variant, i) => !variants.slice(i + 1).some((later) => later.preposition.text === variant.preposition.text))
}

/** Whether the step's rule can be flipped in this derivation: an exception step only when the country is one. */
function canFlip(s: DerivationStep<PrepositionRuleId>): boolean {
  if (!PREPOSITION_FLIPPABLE_RULES.has(s.rule)) return false
  return s.rule !== R.countryGenderExceptions || s.applied
}

function build(request: PlacePrepositionRequest): PlacePreposition {
  const { direction } = request
  const place = checkPlace(request.place)
  if (!(PLACE_DIRECTIONS as readonly string[]).includes(direction)) {
    throw new Error(`unknown direction "${String(direction)}"; expected one of ${PLACE_DIRECTIONS.join(', ')}`)
  }
  const flip: ReadonlySet<PrepositionRuleId> = new Set(request.flip ?? [])
  for (const rule of flip) {
    if (!PREPOSITION_FLIPPABLE_RULES.has(rule)) throw new Error(`rule "${rule}" cannot be flipped`)
  }

  const steps: DerivationStep<PrepositionRuleId>[] = []
  const name = place.fr
  const sound = initialSound(name, place.aspiratedH === true)
  const to = direction === 'to'
  let preposition: string | undefined
  if (place.pos === 'country') {
    // Flipped, the country is treated as a city: à Portugal.
    const flipped = flip.has(R.countryVsCity)
    steps.push(step(R.countryVsCity, 'place', name, flipped ? 'city' : 'country', !flipped, 'vocab-data', flipped, { pos: 'country' }))
    if (!flipped) preposition = countryPreposition(place, sound, to, flip, steps)
  }
  if (preposition === undefined) {
    preposition = to ? 'à' : 'de'
    steps.push(step(to ? R.aCity : R.deCity, 'preposition', name, preposition, true, 'city', false))
  }

  if (preposition === 'de') {
    const flipped = flip.has(R.elisionDe)
    const applied = allowsElision(sound) !== flipped
    if (applied) preposition = "d'"
    steps.push(step(R.elisionDe, 'preposition', 'de', preposition, applied, sound, flipped, { next: name }))
  }

  for (const rule of flip) {
    if (!steps.some((s) => s.rule === rule && s.flipped)) {
      throw new Error(`rule "${rule}" does not occur in the derivation of ${place.id} (${direction})`)
    }
  }

  const parts: Part[] = [
    { role: 'preposition', text: preposition },
    { role: 'place', text: name },
  ]
  return {
    placeId: place.id,
    pos: place.pos,
    direction,
    text: preposition,
    phrase: joinParts(parts),
    parts,
    steps,
    alternatives: [],
    flipped: [...flip],
  }
}

/** The preposition before a country, as en / au / aux or de / du / des (de is elided by the caller). */
function countryPreposition(
  country: Country,
  sound: InitialSound,
  to: boolean,
  flip: ReadonlySet<PrepositionRuleId>,
  steps: DerivationStep<PrepositionRuleId>[],
): string {
  const name = country.fr
  let plural = country.number === 'pl'
  if (plural) {
    const flipped = flip.has(R.countryPlural)
    steps.push(step(R.countryPlural, 'place', name, flipped ? 'sg' : 'pl', !flipped, 'vocab-data', flipped, { number: 'pl' }))
    plural = !flipped
  }
  if (plural) {
    if (to) {
      steps.push(step(R.auxPlural, 'preposition', name, 'aux', true, 'plural', false, { article: 'les' }))
      return 'aux'
    }
    return contraction(R.desPlural, name, 'des', 'les', 'plural', flip, steps)
  }

  const gender = countryGender(country, flip, steps)
  if (gender === 'f') {
    const preposition = to ? 'en' : 'de'
    steps.push(step(to ? R.enFeminine : R.deFeminine, 'preposition', name, preposition, true, 'feminine', false, { gender }))
    return preposition
  }
  if (sound !== 'consonant') {
    // The question en or au only arises before a vowel or an h: a mute h counts as a vowel, an aspirated h does not.
    const flipped = flip.has(R.masculineVowel)
    const applied = allowsElision(sound) !== flipped
    const preposition = to ? 'en' : 'de'
    steps.push(step(R.masculineVowel, 'preposition', name, applied ? preposition : '', applied, sound, flipped, { gender }))
    if (applied) return preposition
  }
  if (to) {
    steps.push(step(R.auMasculine, 'preposition', name, 'au', true, 'masculine', false, { gender, article: 'le' }))
    return 'au'
  }
  return contraction(R.duMasculine, name, 'du', 'le', 'masculine', flip, steps)
}

/** de + le = du, de + les = des; flipped, the plain de stays (de Brésil). */
function contraction(
  rule: PrepositionRuleId,
  name: string,
  contracted: string,
  article: string,
  because: 'masculine' | 'plural',
  flip: ReadonlySet<PrepositionRuleId>,
  steps: DerivationStep<PrepositionRuleId>[],
): string {
  const flipped = flip.has(rule)
  const preposition = flipped ? 'de' : contracted
  steps.push(step(rule, 'preposition', name, preposition, !flipped, because, flipped, { article }))
  return preposition
}

/**
 * The gender of a singular country, explained by the -e rule and its exceptions. Flipping the -e rule reverses
 * its prediction; flipping the exception rule ignores the stored gender of an exception, so the prediction stays.
 */
function countryGender(country: Country, flip: ReadonlySet<PrepositionRuleId>, steps: DerivationStep<PrepositionRuleId>[]): Gender {
  const name = country.fr
  const ending = name.slice(-1).toLowerCase()
  const rulePrediction: Gender = ending === 'e' ? 'f' : 'm'
  const eFlipped = flip.has(R.countryGenderE)
  const predicted: Gender = eFlipped ? other(rulePrediction) : rulePrediction
  steps.push(
    step(R.countryGenderE, 'place', name, predicted, !eFlipped, ending === 'e' ? 'ending-e' : 'other-ending', eFlipped, {
      ending,
    }),
  )

  const exception = country.gender !== rulePrediction
  const exFlipped = flip.has(R.countryGenderExceptions)
  if (exFlipped && !exception) {
    throw new Error(`rule "${R.countryGenderExceptions}" cannot be flipped for ${country.id}: it follows the -e rule`)
  }
  const applied = exception && !exFlipped
  const gender = applied ? country.gender : predicted
  steps.push(step(R.countryGenderExceptions, 'place', predicted, gender, applied, 'vocab-data', exFlipped, { gender: country.gender }))
  return gender
}

function other(gender: Gender): Gender {
  return gender === 'f' ? 'm' : 'f'
}

/** Accepts country and city items only, with the fields the engine needs; throws otherwise. */
function checkPlace(item: VocabItem): Country | City {
  if (item.pos !== 'country' && item.pos !== 'city') {
    throw new Error(`vocab item "${item.id}" is a ${item.pos}, not a country or city`)
  }
  if (ARTICLE.test(item.fr)) {
    throw new Error(`place "${item.id}" (${item.fr}) starts with an article, which the preposition engine does not derive`)
  }
  if (item.pos === 'country') {
    if (item.gender !== 'm' && item.gender !== 'f') {
      throw new Error(`country "${item.id}" needs gender "m" or "f", got "${String(item.gender)}"`)
    }
    if (item.number !== 'sg' && item.number !== 'pl') {
      throw new Error(`country "${item.id}" needs number "sg" or "pl", got "${String(item.number)}"`)
    }
  }
  return item
}
