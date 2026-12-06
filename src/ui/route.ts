// Hash routes of the app. Pure functions so they can be tested without a browser: the router feeds them
// `location.hash` and links are built with `href`.
import type { Exercise, ProefwerkContent, Rule, Topic } from '../core/content/schema.ts'

export type Route =
  | { name: 'start' }
  | { name: 'proefwerk'; schoolyear: string; id: string }
  | { name: 'round'; schoolyear: string; id: string; exerciseId: string; topicId: string | null }
  | { name: 'rule-round'; schoolyear: string; id: string; ruleId: string }
  | { name: 'mix-round'; schoolyear: string; id: string; topicId: string | null }
  | { name: 'not-found' }

/** A route that can be linked to. */
export type LinkRoute = Exclude<Route, { name: 'not-found' }>

const NOT_FOUND: Route = { name: 'not-found' }

/**
 * Parses a location hash such as `#/p/2026-2027/proefwerk-1`. The leading `#` is optional and an empty hash is
 * the start screen. Path segments are percent-decoded; anything that does not match a route is `not-found`.
 */
export function parseRoute(hash: string): Route {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash
  if (raw === '' || raw === '/') return { name: 'start' }
  if (!raw.startsWith('/')) return NOT_FOUND

  const queryStart = raw.indexOf('?')
  const path = queryStart === -1 ? raw.slice(1) : raw.slice(1, queryStart)
  const query = new URLSearchParams(queryStart === -1 ? '' : raw.slice(queryStart + 1))

  let segments: string[]
  try {
    segments = path.split('/').map(decodeURIComponent)
  } catch {
    // Malformed percent-encoding.
    return NOT_FOUND
  }
  if (segments.some((segment) => segment === '')) return NOT_FOUND

  const [section, schoolyear, id, action, target] = segments
  if (section !== 'p') return NOT_FOUND
  const topic = query.get('onderwerp')
  const topicId = topic === null || topic === '' ? null : topic
  if (segments.length === 3) return { name: 'proefwerk', schoolyear, id }
  if (segments.length === 4 && action === 'mix') return { name: 'mix-round', schoolyear, id, topicId }
  if (segments.length === 5 && action === 'oefen') return { name: 'round', schoolyear, id, exerciseId: target, topicId }
  if (segments.length === 5 && action === 'regel') return { name: 'rule-round', schoolyear, id, ruleId: target }
  return NOT_FOUND
}

/** Builds the hash link of a route, the inverse of `parseRoute`. */
export function href(route: LinkRoute): string {
  switch (route.name) {
    case 'start':
      return '#/'
    case 'proefwerk':
      return `#/p/${encodeURIComponent(route.schoolyear)}/${encodeURIComponent(route.id)}`
    case 'round':
      return withTopic(
        `${href({ name: 'proefwerk', schoolyear: route.schoolyear, id: route.id })}/oefen/${encodeURIComponent(route.exerciseId)}`,
        route.topicId,
      )
    case 'mix-round':
      return withTopic(`${href({ name: 'proefwerk', schoolyear: route.schoolyear, id: route.id })}/mix`, route.topicId)
    case 'rule-round':
      return `${href({ name: 'proefwerk', schoolyear: route.schoolyear, id: route.id })}/regel/${encodeURIComponent(route.ruleId)}`
  }
}

function withTopic(base: string, topicId: string | null): string {
  return topicId === null ? base : `${base}?onderwerp=${encodeURIComponent(topicId)}`
}

/** The index entry a proefwerk or round route points to, if the index lists it. */
export function findEntry<E extends { schoolyear: string; id: string }>(
  entries: readonly E[],
  route: { schoolyear: string; id: string },
): E | undefined {
  return entries.find((entry) => entry.schoolyear === route.schoolyear && entry.id === route.id)
}

/** The exercise and optional topic a round route points to, or undefined if either does not exist. */
export function findRound(
  content: ProefwerkContent,
  route: { exerciseId: string; topicId: string | null },
): { exercise: Exercise; topic: Topic | null } | undefined {
  const exercise = content.exercises.find((candidate) => candidate.id === route.exerciseId)
  if (exercise === undefined) return undefined
  const found = findTopic(content, route)
  return found === undefined ? undefined : { exercise, topic: found.topic }
}

/** The optional topic a round or mix round route points to, or undefined if it does not exist. */
export function findTopic(content: ProefwerkContent, route: { topicId: string | null }): { topic: Topic | null } | undefined {
  if (route.topicId === null) return { topic: null }
  const topic = content.meta.topics.find((candidate) => candidate.id === route.topicId)
  return topic === undefined ? undefined : { topic }
}

/** The rule card a rule round route points to, or undefined if the proefwerk has none with that id. */
export function findRule(content: ProefwerkContent, route: { ruleId: string }): Rule | undefined {
  return content.rules.find((rule) => rule.id === route.ruleId)
}
