// The présent of one verb for one person: irregular forms from the data, regular forms from stem + ending,
// with the stem changes of the -er types and the -ger/-cer spelling rules.
import type { Person, StemChange, Verb } from '../content/schema.ts'
import { step } from './derivation.ts'
import type { DerivationStep } from './derivation.ts'
import { CONJUGATION_RULES } from './rules.ts'
import type { ConjugationRuleId } from './rules.ts'
import { allowsElision, initialSound } from './sound.ts'

/** The verb as a student names it: a pronominal verb with se, elided to s' before a vowel or mute h (se lever, s'amuser). */
export function verbName(verb: Verb): string {
  if (!verb.pronominal) return verb.infinitive
  return allowsElision(initialSound(verb.infinitive, verb.aspiratedH === true)) ? `s'${verb.infinitive}` : `se ${verb.infinitive}`
}

const ENDINGS: Record<'er' | 'ir' | 're', Record<Person, string>> = {
  er: { je: 'e', tu: 'es', il: 'e', nous: 'ons', vous: 'ez', ils: 'ent' },
  ir: { je: 'is', tu: 'is', il: 'it', nous: 'issons', vous: 'issez', ils: 'issent' },
  re: { je: 's', tu: 's', il: '', nous: 'ons', vous: 'ez', ils: 'ent' },
}

const GROUP_RULE = {
  er: CONJUGATION_RULES.presentEr,
  ir: CONJUGATION_RULES.presentIr,
  re: CONJUGATION_RULES.presentRe,
} as const

/** Persons whose -er ending is unstressed (e, es, e, ent): the stem changes apply here. */
const BOOT_PERSONS: ReadonlySet<Person> = new Set<Person>(['je', 'tu', 'il', 'ils'])

const CONSONANTS = '[^aeiouyàâäéèêëîïôöùûü]+'

const STEM_CHANGES: Record<StemChange, { rule: ConjugationRuleId; pattern: RegExp; change: (stem: string) => string }> = {
  acheter: {
    rule: CONJUGATION_RULES.stemAcheter,
    pattern: new RegExp(`e(${CONSONANTS})$`),
    change: (stem) => stem.replace(new RegExp(`e(${CONSONANTS})$`), 'è$1'),
  },
  repeter: {
    rule: CONJUGATION_RULES.stemRepeter,
    pattern: new RegExp(`é(${CONSONANTS})$`),
    change: (stem) => stem.replace(new RegExp(`é(${CONSONANTS})$`), 'è$1'),
  },
  payer: {
    rule: CONJUGATION_RULES.stemPayer,
    pattern: /y$/,
    change: (stem) => `${stem.slice(0, -1)}i`,
  },
  appeler: {
    rule: CONJUGATION_RULES.stemAppeler,
    pattern: /e[lt]$/,
    change: (stem) => stem + stem.slice(-1),
  },
}

/** The présent form without subject or reflexive pronoun, e.g. `lève`. Records its steps in `steps`. */
export function presentForm(
  verb: Verb,
  person: Person,
  flip: ReadonlySet<ConjugationRuleId>,
  steps: DerivationStep<ConjugationRuleId>[],
): string {
  const part = 'verb'
  if (verb.group === 'irregular') {
    if (verb.present === undefined) {
      throw new Error(`irregular verb "${verb.id}" has no présent forms in verbs.json`)
    }
    const form = verb.present[person]
    steps.push(step(CONJUGATION_RULES.presentIrregular, part, verb.infinitive, form, true, 'verb-data', false, { person }))
    return form
  }

  const group = verb.group
  if (!verb.infinitive.endsWith(group)) {
    throw new Error(`regular -${group} verb "${verb.id}" must end in -${group}, got "${verb.infinitive}"`)
  }
  if (group === 're' && (!/dre$/.test(verb.infinitive) || /(indre|oudre|prendre)$/.test(verb.infinitive))) {
    throw new Error(
      `verb "${verb.id}" (${verb.infinitive}) does not follow the regular -dre model (vendre); mark it irregular and list its présent forms`,
    )
  }
  if (verb.stemChange !== undefined && group !== 'er') {
    throw new Error(`verb "${verb.id}" has a stem change but is not a regular -er verb`)
  }

  let stem = verb.infinitive.slice(0, -group.length)
  const ending = ENDINGS[group][person]

  if (verb.stemChange !== undefined) {
    const { rule, pattern, change } = STEM_CHANGES[verb.stemChange]
    if (!pattern.test(stem)) {
      throw new Error(`verb "${verb.id}" (${verb.infinitive}) does not fit stem change type ${verb.stemChange}`)
    }
    const boot = BOOT_PERSONS.has(person)
    const flipped = flip.has(rule)
    const applied = boot !== flipped
    const changed = applied ? change(stem) : stem
    steps.push(step(rule, part, stem, changed, applied, boot ? 'boot-person' : 'nous-vous', flipped, { person, verb: verbName(verb) }))
    stem = changed
  }

  if (group === 'er' && ending.startsWith('o')) {
    if (verb.infinitive.endsWith('ger')) {
      const flipped = flip.has(CONJUGATION_RULES.spellingGer)
      const changed = flipped ? stem : `${stem}e`
      steps.push(step(CONJUGATION_RULES.spellingGer, part, stem, changed, !flipped, 'before-o', flipped, { ending }))
      stem = changed
    } else if (verb.infinitive.endsWith('cer')) {
      const flipped = flip.has(CONJUGATION_RULES.spellingCer)
      const changed = flipped ? stem : `${stem.slice(0, -1)}ç`
      steps.push(step(CONJUGATION_RULES.spellingCer, part, stem, changed, !flipped, 'before-o', flipped, { ending }))
      stem = changed
    }
  }

  const form = stem + ending
  steps.push(step(GROUP_RULE[group], part, stem, form, true, 'group', false, { person, ending }))
  return form
}
