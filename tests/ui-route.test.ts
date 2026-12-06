import { describe, expect, it } from 'vitest'
import type { ProefwerkContent } from '../src/core/content/schema.ts'
import { findEntry, findRound, findRule, findTopic, href, parseRoute, type LinkRoute } from '../src/ui/route.ts'

describe('parseRoute', () => {
  it('reads the start screen from an empty or root hash', () => {
    for (const hash of ['', '#', '#/', '/']) expect(parseRoute(hash)).toEqual({ name: 'start' })
  })

  it('reads a proefwerk home', () => {
    expect(parseRoute('#/p/2026-2027/proefwerk-1')).toEqual({ name: 'proefwerk', schoolyear: '2026-2027', id: 'proefwerk-1' })
  })

  it('reads a round with and without a topic', () => {
    expect(parseRoute('#/p/2026-2027/proefwerk-1/oefen/woorden')).toEqual({
      name: 'round',
      schoolyear: '2026-2027',
      id: 'proefwerk-1',
      exerciseId: 'woorden',
      topicId: null,
    })
    expect(parseRoute('#/p/2026-2027/proefwerk-1/oefen/woorden?onderwerp=d1-er1-landen')).toMatchObject({
      name: 'round',
      exerciseId: 'woorden',
      topicId: 'd1-er1-landen',
    })
  })

  it('reads a rule round', () => {
    expect(parseRoute('#/p/2026-2027/proefwerk-1/regel/elision-je')).toEqual({
      name: 'rule-round',
      schoolyear: '2026-2027',
      id: 'proefwerk-1',
      ruleId: 'elision-je',
    })
  })

  it('reads a mix round with and without a topic', () => {
    expect(parseRoute('#/p/2026-2027/proefwerk-1/mix')).toEqual({
      name: 'mix-round',
      schoolyear: '2026-2027',
      id: 'proefwerk-1',
      topicId: null,
    })
    expect(parseRoute('#/p/2026-2027/proefwerk-1/mix?onderwerp=d1-er1-landen')).toMatchObject({
      name: 'mix-round',
      topicId: 'd1-er1-landen',
    })
    expect(parseRoute('#/p/a/b/mix?onderwerp=')).toMatchObject({ topicId: null })
  })

  it('treats an empty topic as no topic and ignores other query parameters', () => {
    expect(parseRoute('#/p/a/b/oefen/c?onderwerp=')).toMatchObject({ topicId: null })
    expect(parseRoute('#/p/a/b/oefen/c?x=1&onderwerp=t')).toMatchObject({ topicId: 't' })
    expect(parseRoute('#/p/a/b?x=1')).toEqual({ name: 'proefwerk', schoolyear: 'a', id: 'b' })
  })

  it('decodes percent-encoded segments and topics', () => {
    expect(parseRoute('#/p/a%2Fb/c%20d')).toEqual({ name: 'proefwerk', schoolyear: 'a/b', id: 'c d' })
    expect(parseRoute('#/p/a/b/oefen/c?onderwerp=x%26y')).toMatchObject({ topicId: 'x&y' })
  })

  it('reports unknown paths as not-found', () => {
    for (const hash of [
      '#p/a/b',
      '#/x',
      '#/p',
      '#/p/a',
      '#/p/a/b/',
      '#/p//b',
      '#/p/a/b/oefen',
      '#/p/a/b/speel/c',
      '#/p/a/b/oefen/c/d',
      '#/p/a/b/regel',
      '#/p/a/b/regel/c/d',
      '#/p/a/b/mix/c',
      '#/p/a/b/mixen',
      '#/q/a/b',
      '#/p/a/%E0%A4%A',
    ]) {
      expect(parseRoute(hash), hash).toEqual({ name: 'not-found' })
    }
  })
})

describe('href', () => {
  it('builds the expected links', () => {
    expect(href({ name: 'start' })).toBe('#/')
    expect(href({ name: 'proefwerk', schoolyear: '2026-2027', id: 'proefwerk-1' })).toBe('#/p/2026-2027/proefwerk-1')
    expect(href({ name: 'round', schoolyear: '2026-2027', id: 'proefwerk-1', exerciseId: 'woorden', topicId: 'd1-er1-landen' })).toBe(
      '#/p/2026-2027/proefwerk-1/oefen/woorden?onderwerp=d1-er1-landen',
    )
    expect(href({ name: 'rule-round', schoolyear: '2026-2027', id: 'proefwerk-1', ruleId: 'elision-je' })).toBe(
      '#/p/2026-2027/proefwerk-1/regel/elision-je',
    )
    expect(href({ name: 'mix-round', schoolyear: '2026-2027', id: 'proefwerk-1', topicId: null })).toBe('#/p/2026-2027/proefwerk-1/mix')
    expect(href({ name: 'mix-round', schoolyear: '2026-2027', id: 'proefwerk-1', topicId: 'd1-er1-landen' })).toBe(
      '#/p/2026-2027/proefwerk-1/mix?onderwerp=d1-er1-landen',
    )
  })

  it('encodes characters that would change the route', () => {
    expect(href({ name: 'round', schoolyear: 'a/b', id: 'c?d', exerciseId: 'e#f', topicId: 'g&h' })).toBe(
      '#/p/a%2Fb/c%3Fd/oefen/e%23f?onderwerp=g%26h',
    )
  })

  it('round-trips through parseRoute', () => {
    const routes: LinkRoute[] = [
      { name: 'start' },
      { name: 'proefwerk', schoolyear: '2026-2027', id: 'proefwerk-1' },
      { name: 'round', schoolyear: '2026-2027', id: 'proefwerk-1', exerciseId: 'woorden', topicId: null },
      { name: 'round', schoolyear: '2026-2027', id: 'proefwerk-1', exerciseId: 'woorden', topicId: 'd1-er1-landen' },
      { name: 'round', schoolyear: 'a/b', id: 'c?d %', exerciseId: 'é#f', topicId: 'g&h=i+j' },
      { name: 'rule-round', schoolyear: 'a/b', id: 'c', ruleId: 'd?e#f' },
      { name: 'mix-round', schoolyear: 'a/b', id: 'c', topicId: null },
      { name: 'mix-round', schoolyear: 'a/b', id: 'c', topicId: 'g&h=i+j' },
    ]
    for (const route of routes) expect(parseRoute(href(route))).toEqual(route)
  })
})

describe('route lookups', () => {
  const entries = [
    { schoolyear: '2025-2026', id: 'proefwerk-1' },
    { schoolyear: '2026-2027', id: 'proefwerk-1' },
  ]

  it('finds an entry by schoolyear and id', () => {
    expect(findEntry(entries, { schoolyear: '2026-2027', id: 'proefwerk-1' })).toBe(entries[1])
    expect(findEntry(entries, { schoolyear: '2026-2027', id: 'proefwerk-2' })).toBeUndefined()
  })

  const content = {
    meta: { title: 'Proefwerk', topics: [{ id: 'landen', label: 'Landen' }] },
    exercises: [{ id: 'woorden' }],
    rules: [{ id: 'elision-je' }],
  } as unknown as ProefwerkContent

  it('finds the exercise and topic of a round', () => {
    expect(findRound(content, { exerciseId: 'woorden', topicId: null })).toEqual({ exercise: { id: 'woorden' }, topic: null })
    expect(findRound(content, { exerciseId: 'woorden', topicId: 'landen' })?.topic).toEqual({ id: 'landen', label: 'Landen' })
  })

  it('rejects an unknown exercise or topic', () => {
    expect(findRound(content, { exerciseId: 'zinnen', topicId: null })).toBeUndefined()
    expect(findRound(content, { exerciseId: 'woorden', topicId: 'weer' })).toBeUndefined()
  })

  it('finds the optional topic of a mix round', () => {
    expect(findTopic(content, { topicId: null })).toEqual({ topic: null })
    expect(findTopic(content, { topicId: 'landen' })).toEqual({ topic: { id: 'landen', label: 'Landen' } })
    expect(findTopic(content, { topicId: 'weer' })).toBeUndefined()
  })

  it('finds the rule card of a rule round', () => {
    expect(findRule(content, { ruleId: 'elision-je' })).toEqual({ id: 'elision-je' })
    expect(findRule(content, { ruleId: 'negation' })).toBeUndefined()
  })
})
