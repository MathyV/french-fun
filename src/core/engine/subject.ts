// Subject pronouns, the verb form each one selects, and the gender and number used for participle agreement.
import type { Person } from '../content/schema.ts'

export const SUBJECT_PRONOUNS = ['je', 'tu', 'il', 'elle', 'on', 'nous', 'vous', 'ils', 'elles'] as const
export type SubjectPronoun = (typeof SUBJECT_PRONOUNS)[number]
export type Gender = 'm' | 'f'
export type GrammaticalNumber = 'sg' | 'pl'

/**
 * The subject of a conjugation. `gender` and `number` describe who the subject refers to; they matter only for
 * the agreement of the past participle. Pronouns that fix them (il, elle, ils, elles, je, tu, nous) reject a
 * conflicting value.
 */
export interface Subject {
  pronoun: SubjectPronoun
  gender?: Gender
  number?: GrammaticalNumber
}

/** Where the gender and number used for agreement came from. */
export type AgreementSource = 'pronoun' | 'request' | 'on-default'

export interface SubjectAgreement {
  gender: Gender
  number: GrammaticalNumber
  genderSource: AgreementSource
  numberSource: AgreementSource
}

const PERSON_OF: Record<SubjectPronoun, Person> = {
  je: 'je',
  tu: 'tu',
  il: 'il',
  elle: 'il',
  on: 'il',
  nous: 'nous',
  vous: 'vous',
  ils: 'ils',
  elles: 'ils',
}

const FIXED: Record<SubjectPronoun, { gender?: Gender; number?: GrammaticalNumber }> = {
  je: { number: 'sg' },
  tu: { number: 'sg' },
  il: { gender: 'm', number: 'sg' },
  elle: { gender: 'f', number: 'sg' },
  on: {},
  nous: { number: 'pl' },
  vous: {},
  ils: { gender: 'm', number: 'pl' },
  elles: { gender: 'f', number: 'pl' },
}

/** Default agreement of indefinite `on`: masculine singular (on est parti). */
const ON_DEFAULT = { gender: 'm', number: 'sg' } as const

/** The présent key (je, tu, il, nous, vous, ils) whose form this subject takes. */
export function personOf(pronoun: SubjectPronoun): Person {
  return PERSON_OF[pronoun]
}

/** Throws when the subject is not a known pronoun or contradicts the gender or number the pronoun fixes. */
export function checkSubject(subject: Subject): void {
  if (!(SUBJECT_PRONOUNS as readonly string[]).includes(subject.pronoun)) {
    throw new Error(`unknown subject pronoun "${subject.pronoun}"; expected one of ${SUBJECT_PRONOUNS.join(', ')}`)
  }
  const fixed = FIXED[subject.pronoun]
  if (subject.gender !== undefined && subject.gender !== 'm' && subject.gender !== 'f') {
    throw new Error(`subject gender must be "m" or "f", got "${String(subject.gender)}"`)
  }
  if (subject.number !== undefined && subject.number !== 'sg' && subject.number !== 'pl') {
    throw new Error(`subject number must be "sg" or "pl", got "${String(subject.number)}"`)
  }
  if (fixed.gender !== undefined && subject.gender !== undefined && subject.gender !== fixed.gender) {
    throw new Error(`subject "${subject.pronoun}" is always gender "${fixed.gender}", got "${subject.gender}"`)
  }
  if (fixed.number !== undefined && subject.number !== undefined && subject.number !== fixed.number) {
    throw new Error(`subject "${subject.pronoun}" is always number "${fixed.number}", got "${subject.number}"`)
  }
}

/**
 * Gender and number for the agreement of the past participle. `on` defaults to masculine singular; je, tu and
 * nous need a gender, vous needs a gender and a number, because the answer depends on them.
 */
export function subjectAgreement(subject: Subject): SubjectAgreement {
  const fixed = FIXED[subject.pronoun]
  const pick = <T extends string>(
    fixedValue: T | undefined,
    requested: T | undefined,
    onDefault: T,
    field: 'gender' | 'number',
  ): { value: T; source: AgreementSource } => {
    if (fixedValue !== undefined) return { value: fixedValue, source: 'pronoun' }
    if (requested !== undefined) return { value: requested, source: 'request' }
    if (subject.pronoun === 'on') return { value: onDefault, source: 'on-default' }
    throw new Error(
      `subject "${subject.pronoun}" needs a ${field} in the passé composé: the participle agreement depends on it`,
    )
  }
  const gender = pick<Gender>(fixed.gender, subject.gender, ON_DEFAULT.gender, 'gender')
  const number = pick<GrammaticalNumber>(fixed.number, subject.number, ON_DEFAULT.number, 'number')
  return {
    gender: gender.value,
    number: number.value,
    genderSource: gender.source,
    numberSource: number.source,
  }
}
