// Sentence templates of templates.json: what fills the verb of a template (a verb or an activity such as faire du
// camping), the subjects a template subject stands for, and the French and Dutch sentence built from a filled
// template. Shared by content validation and the template generator. Node-runnable (see schema.ts).
// See docs/CONTENT-SCHEMA.md "templates.json".
import type { NlVerb, Template, TemplatePronoun, TemplateSubject, TemplateTense, Verb, VocabItem } from './schema.ts'
import type { Subject } from '../engine/subject.ts'

/** Where both frames start: the subject and the verb group. */
export const FRAME_START = '{subject} {verb}'

/** The placeholder of the Dutch frame for the end of the Dutch verb group: the participle or the infinitive. */
export const VERB_END = '{verbEnd}'

/**
 * What fills the verb of a template: a verb of verbs.json, or an activity of vocab.json whose first word is the
 * infinitive of a verb (faire du camping: faire, with the object du camping after it).
 */
export interface TemplateVerb {
  /** The id in the template's `verbs`: a verb id or a vocab id. */
  id: string
  verb: Verb
  /** French words after the conjugated verb (du camping); null for a verb on its own. */
  object: string | null
  nl: NlVerb
}

/**
 * Resolves an id of a template's `verbs`, or explains why it cannot fill a verb: an unknown id, an expression that
 * does not start with the infinitive of exactly one verb that is not pronominal, or missing Dutch verb forms.
 */
export function resolveTemplateVerb(
  id: string,
  verbs: readonly Verb[],
  vocab: ReadonlyMap<string, VocabItem>,
): TemplateVerb | string {
  const verb = verbs.find((candidate) => candidate.id === id)
  if (verb !== undefined) {
    if (verb.nlVerb === undefined) return `verb "${id}" has no Dutch verb forms (nlVerb) in verbs.json`
    return { id, verb, object: null, nl: verb.nlVerb }
  }
  const word = vocab.get(id)
  if (word === undefined) return `unknown verb or activity id "${id}"`
  if (word.pos !== 'other') return `"${id}" is neither a verb nor an activity (a vocab expression of pos "other")`
  const activity = activityVerb(word.fr, verbs)
  if (typeof activity === 'string') return `activity "${id}": ${activity}`
  if (word.nlVerb === undefined) return `activity "${id}" has no Dutch verb forms (nlVerb) in vocab.json`
  return { id, verb: activity.verb, object: activity.object, nl: word.nlVerb }
}

/**
 * The verb an activity starts with and the words after it: faire du camping is faire with du camping. The verb is
 * the one verb of verbs.json, not pronominal, whose infinitive is the expression's first word; a string explains
 * why there is none.
 */
export function activityVerb(fr: string, verbs: readonly Verb[]): { verb: Verb; object: string } | string {
  const match = /^(\S+) (.+)$/u.exec(fr)
  if (match === null) return `"${fr}" has no words after its verb`
  const found = verbs.filter((verb) => !verb.pronominal && verb.infinitive === match[1])
  if (found.length !== 1) return `"${fr}" does not start with the infinitive of exactly one verb that is not pronominal`
  return { verb: found[0], object: match[2] }
}

/** The French subjects a template subject stands for: each way it can be written, with its gender and number. */
export interface SubjectVariant {
  subject: Subject
  /** The French subject when it is a noun (ma cousine); null for the pronoun of `subject`. */
  noun: string | null
}

/**
 * The French subjects that translate the Dutch subject of `subject`, the subject's own first. In the passé composé
 * je, tu, nous and vous (plural: jullie) are written with either gender; ils and elles are both ze. A noun has one.
 */
export function subjectVariants(subject: TemplateSubject, tense: TemplateTense): SubjectVariant[] {
  if (typeof subject !== 'string') {
    const pronoun = subject.number === 'pl' ? (subject.gender === 'f' ? 'elles' : 'ils') : subject.gender === 'f' ? 'elle' : 'il'
    return [{ subject: { pronoun }, noun: subject.fr }]
  }
  const pc = tense === 'passe-compose'
  const gendered = (pronoun: TemplatePronoun, number?: 'pl'): SubjectVariant[] =>
    pc
      ? (['m', 'f'] as const).map((gender) => ({ subject: { pronoun, gender, ...(number === undefined ? {} : { number }) }, noun: null }))
      : [{ subject: { pronoun, ...(number === undefined ? {} : { number }) }, noun: null }]
  switch (subject) {
    case 'je':
    case 'tu':
    case 'nous':
      return gendered(subject)
    case 'vous':
      return gendered(subject, 'pl')
    case 'ils':
      return [{ subject: { pronoun: 'ils' }, noun: null }, { subject: { pronoun: 'elles' }, noun: null }]
    case 'elles':
      return [{ subject: { pronoun: 'elles' }, noun: null }, { subject: { pronoun: 'ils' }, noun: null }]
    case 'il':
    case 'elle':
      return [{ subject: { pronoun: subject }, noun: null }]
  }
}

/** A noun subject in place of the pronoun at the start of a conjugated form (elle s'est levée: ma cousine s'est levée). */
export function withSubject(form: string, variant: SubjectVariant): string {
  if (variant.noun === null) return form
  const pronoun = `${variant.subject.pronoun} `
  if (!form.startsWith(pronoun)) throw new Error(`form "${form}" does not start with "${pronoun}"`)
  return `${variant.noun} ${form.slice(pronoun.length)}`
}

/** Where a time expression stands in the sentence: at the start (Hier, je ...) or at the end (... tôt hier). */
export type TimePosition = 'front' | 'end'

/** The French frame after `{subject} {verb}`, such as ` tôt.`. Throws when the frame does not start with them. */
function frameRest(frame: string): string {
  if (!frame.startsWith(FRAME_START)) throw new Error(`frame "${frame}" does not start with ${FRAME_START}`)
  return frame.slice(FRAME_START.length)
}

/**
 * The French sentence: the conjugated form (with its subject), the activity's object, the rest of the frame, and the
 * time expression at the start with a comma or at the end. Starts with a capital.
 */
export function frenchSentence(
  template: Template,
  form: string,
  object: string | null,
  time: string | null,
  position: TimePosition,
): string {
  const core = `${form}${object === null ? '' : ` ${object}`}${frameRest(template.fr)}`
  if (time === null) return capitalise(core)
  if (position === 'front') return capitalise(`${time}, ${core}`)
  const end = /^(.*?)([.!?])$/su.exec(core)
  if (end === null) throw new Error(`frame "${template.fr}" does not end with a full stop`)
  return capitalise(`${end[1]} ${time}${end[2]}`)
}

/** Dutch grammatical person, which decides the form of hebben, zijn and gaan and the reflexive pronoun. */
type NlPerson = '1sg' | '2sg' | '3sg' | '1pl' | '2pl' | '3pl'

const NL_PRONOUNS: Record<TemplatePronoun, { text: string; person: NlPerson }> = {
  je: { text: 'ik', person: '1sg' },
  tu: { text: 'je', person: '2sg' },
  il: { text: 'hij', person: '3sg' },
  elle: { text: 'ze', person: '3sg' },
  nous: { text: 'we', person: '1pl' },
  vous: { text: 'jullie', person: '2pl' },
  ils: { text: 'ze', person: '3pl' },
  elles: { text: 'ze', person: '3pl' },
}

/** The finite verbs of the Dutch sentences, with the form after the subject and the form before je (heb je). */
const NL_FINITE: Record<'hebben' | 'zijn' | 'gaan', Record<NlPerson, string> & { inverted2sg: string }> = {
  hebben: { '1sg': 'heb', '2sg': 'hebt', '3sg': 'heeft', '1pl': 'hebben', '2pl': 'hebben', '3pl': 'hebben', inverted2sg: 'heb' },
  zijn: { '1sg': 'ben', '2sg': 'bent', '3sg': 'is', '1pl': 'zijn', '2pl': 'zijn', '3pl': 'zijn', inverted2sg: 'ben' },
  gaan: { '1sg': 'ga', '2sg': 'gaat', '3sg': 'gaat', '1pl': 'gaan', '2pl': 'gaan', '3pl': 'gaan', inverted2sg: 'ga' },
}

const NL_REFLEXIVE: Record<NlPerson, string> = { '1sg': 'me', '2sg': 'je', '3sg': 'zich', '1pl': 'ons', '2pl': 'je', '3pl': 'zich' }

const ZICH = 'zich '

/** The Dutch subject of a template subject and its person. */
function nlSubject(subject: TemplateSubject): { text: string; person: NlPerson } {
  if (typeof subject === 'string') return NL_PRONOUNS[subject]
  return { text: subject.nl, person: subject.number === 'pl' ? '3pl' : '3sg' }
}

/**
 * The Dutch sentence. The finite verb is hebben or zijn (the verb's Dutch auxiliary) in the passé composé and the
 * passé récent, gaan in the futur proche; a reflexive verb (zich douchen) gets its pronoun after it, the passé récent
 * gets net. With `inverted`, the time expression starts the sentence and the subject follows the finite verb
 * (Gisteren ben ik vroeg opgestaan.); otherwise the time expression follows the finite verb group (Ik ben gisteren
 * vroeg opgestaan.). The rest is the Dutch frame after `{subject} {verb}`, with `{verbEnd}` the participle or the
 * infinitive.
 */
export function dutchSentence(
  template: Template,
  subject: TemplateSubject,
  nl: NlVerb,
  time: string | null,
  inverted: boolean,
): string {
  const { text, person } = nlSubject(subject)
  const reflexive = nl.infinitive.startsWith(ZICH)
  const finiteVerb = template.tense === 'futur-proche' ? 'gaan' : nl.auxiliary
  const forms = NL_FINITE[finiteVerb]
  const verbEnd = template.tense === 'futur-proche' ? (reflexive ? nl.infinitive.slice(ZICH.length) : nl.infinitive) : nl.participle
  const rest = frameRest(template.nl).replace(VERB_END, verbEnd)
  const after = [...(reflexive ? [NL_REFLEXIVE[person]] : []), ...(template.tense === 'passe-recent' ? ['net'] : [])]
  if (inverted) {
    if (time === null) throw new Error('an inverted Dutch sentence starts with a time expression')
    const finite = person === '2sg' ? forms.inverted2sg : forms[person]
    return capitalise([time, finite, text, ...after].join(' ') + rest)
  }
  return capitalise([text, forms[person], ...after, ...(time === null ? [] : [time])].join(' ') + rest)
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Dutch words that negate, per French negation word, one of which the Dutch frame of a negated template holds. */
export const NL_NEGATION: Readonly<Record<NonNullable<Template['negation']>, RegExp>> = {
  pas: /\b(niet|geen)\b/u,
  jamais: /\bnooit\b/u,
  plus: /\bmeer\b/u,
}

/** Any Dutch negation word, which the Dutch frame of a template without negation must not hold. */
export const NL_ANY_NEGATION = /\b(niet|geen|nooit)\b/u

/** French words that start a direct object: a complement after the verb that starts with one is its object. */
export const DIRECT_OBJECT_START = /^(un|une|des|du|le|la|les|l'|de la|de l')(\s|$|(?<=')\S)/u

/** Indefinite and partitive articles, which negation turns into de (pas de camping): the engine does not derive that. */
export const INDEFINITE_START = /^(un|une|des|du|de la|de l')(\s|(?<=')\S)/u
