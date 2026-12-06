// The Dutch text around a Prompt: instructions, tense names, gender and number cues for the subject, and the gap.
import type { Tense } from '../../core/content/schema.ts'
import type { NegationWord, Subject } from '../../core/engine/index.ts'
import type { Prompt, ReadingPassage } from '../../core/generators/index.ts'

/** Tense names as the class knows them from the French lessons. */
export const TENSE_LABELS: Readonly<Record<Tense, string>> = {
  present: 'présent',
  'futur-proche': 'futur proche',
  'passe-recent': 'passé récent',
  'passe-compose': 'passé composé',
}

/**
 * The Dutch cue for who a subject refers to, when its gender or number matters for the form: `meisje` or `jongen`
 * for je and tu, `meisjes` or `jongens` for nous, and for vous whether it is one person (polite) or several.
 * Null when the pronoun says it all.
 */
export function subjectCue(subject: Subject): string | null {
  const { pronoun, gender, number } = subject
  switch (pronoun) {
    case 'je':
    case 'tu':
      return gender === undefined ? null : gender === 'f' ? 'meisje' : 'jongen'
    case 'nous':
      return gender === undefined ? null : gender === 'f' ? 'meisjes' : 'jongens'
    case 'vous':
      if (number === 'sg') return gender === undefined ? 'een persoon, beleefd' : `een ${gender === 'f' ? 'vrouw' : 'man'}, beleefd`
      if (number === 'pl') return gender === undefined ? 'meerdere personen' : `meerdere ${gender === 'f' ? 'meisjes' : 'jongens'}`
      return gender === undefined ? null : gender === 'f' ? 'vrouwelijk' : 'mannelijk'
    default:
      return null
  }
}

/** The subject as shown: the pronoun with its cue in brackets, e.g. `je (meisje)`. */
export function subjectLabel(subject: Subject): string {
  const cue = subjectCue(subject)
  return cue === null ? subject.pronoun : `${subject.pronoun} (${cue})`
}

/** The negation instruction, e.g. `ontkennend met ne ... pas`. */
export function negationLabel(negation: NegationWord): string {
  return `ontkennend met ne ... ${negation}`
}

/** The pieces of a gap sentence: `answer` is null while the gap is still open. */
export interface GapParts {
  before: string
  answer: string | null
  /** The text after the gap, with the space that separates it from the answer or the blank. */
  after: string
}

/**
 * Splits a gap prompt for display. `before` ends with its own space; the answer is followed by a space unless it
 * ends in an apostrophe (d'Italie) or the text after it starts with a full stop or comma (Je porte un bonnet.). An
 * open gap is followed by a space before a word, so it does not give the answer away.
 */
export function gapParts(prompt: Extract<Prompt, { kind: 'gap' }>, answer: string | null = null): GapParts {
  const joined = (answer !== null && /['’]$/.test(answer)) || /^[.,]/.test(prompt.after)
  return { before: prompt.before, answer, after: prompt.after === '' || joined ? prompt.after : ` ${prompt.after}` }
}

/** What a prompt shows, in Dutch around the French. `lang` marks the language of `text` for screen readers. */
export type PromptText =
  | { kind: 'translate'; instruction: string; text: string; lang: 'nl' | 'fr'; cue: string | null }
  | {
      kind: 'conjugate'
      instruction: string
      verb: string
      verbNl: string
      tense: string
      subject: string
      negation: string | null
      /** That the answer is the whole form with its subject (je me lève, not me lève). */
      answerForm: string
    }
  | { kind: 'gap'; instruction: string; parts: GapParts; nl: string | null }
  | { kind: 'question'; text: string }
  | { kind: 'reply'; instruction: string; situation: string; text: string; nl: string }
  | { kind: 'reading'; instruction: string; passage: ReadingPassage; question: string }

const FORM_CUES = { m: 'mannelijk', f: 'vrouwelijk' } as const

/**
 * Builds the Dutch text of a prompt; `answer` fills the gap of a gap prompt once it is answered. `typed` tells that
 * the answer is typed, so a gap shows its `nlTyped` where it has one.
 */
export function promptText(prompt: Prompt, answer: string | null = null, typed = false): PromptText {
  switch (prompt.kind) {
    case 'translate': {
      const cues = [...(prompt.cues ?? []), ...(prompt.form === undefined ? [] : [FORM_CUES[prompt.form]])]
      return {
        kind: 'translate',
        instruction: prompt.from === 'nl' ? 'Vertaal naar het Frans' : 'Vertaal naar het Nederlands',
        text: prompt.text,
        lang: prompt.from,
        cue: cues.length === 0 ? null : cues.join(', '),
      }
    }
    case 'conjugate':
      return {
        kind: 'conjugate',
        instruction: 'Vervoeg',
        verb: prompt.verbLabel,
        verbNl: prompt.verbNl,
        tense: TENSE_LABELS[prompt.tense],
        subject: subjectLabel(prompt.subject),
        negation: prompt.negation === null ? null : negationLabel(prompt.negation),
        answerForm: 'Met het onderwerp erbij.',
      }
    case 'gap':
      return {
        kind: 'gap',
        instruction: 'Vul de zin aan',
        parts: gapParts(prompt, answer),
        nl: (typed ? prompt.nlTyped : undefined) ?? prompt.nl ?? null,
      }
    case 'question':
      return { kind: 'question', text: prompt.text }
    case 'reply':
      return { kind: 'reply', instruction: 'Wat antwoord je?', situation: prompt.situation, text: prompt.text, nl: prompt.nl }
    case 'reading':
      return { kind: 'reading', instruction: 'Lees de tekst en beantwoord de vraag.', passage: prompt.text, question: prompt.question }
  }
}
