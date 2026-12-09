// Seeds and walks through the rounds the tests and the screenshots share.
import type { Page } from '@playwright/test'
import { answerKey } from './answer-key.ts'
import type { AnswerKey } from './answer-key.ts'
import { expect, GLOBAL_KEY, PROEFWERK, PROGRESS_KEY, seedStorage, stored, TODAY, YESTERDAY } from './fixtures.ts'
import { answerAnything, chooseCorrect, controls, expectedAnswer, isChatStep, roundState, withoutAccents } from './round.ts'

/** Most steps a round of these tests takes; a guard against a loop that never ends. */
const MAX_STEPS = 60

/** Recent first typed answers that all went wrong: the answer mode then asks no item below box 4 to be typed. */
const POOR_TYPING = [false, false, false, false]

/** Progress of items seen once and due today: a round asks due items first (docs/PROGRESS.md). */
function dueItems(keys: readonly string[]): Record<string, unknown> {
  return Object.fromEntries(keys.map((key) => [key, { box: 1, due: TODAY, last: YESTERDAY, seen: 1, wrong: 0 }]))
}

/** A week after TODAY: an item due then is not due in the tests. */
const NEXT_WEEK = '2026-10-12'

/**
 * Progress of the exercise's items other than `due`: seen and not due, so no unseen item claims the slots a round
 * keeps for new items (docs/PROGRESS.md) and the `due` items fill the round.
 */
export function othersSeen(key: AnswerKey, due: readonly string[]): Record<string, unknown> {
  const asked = new Set(due)
  return Object.fromEntries(
    key.items
      .filter((item) => !asked.has(item.key))
      .map((item) => [item.key, { box: 2, due: NEXT_WEEK, last: YESTERDAY, seen: 1, wrong: 0 }]),
  )
}

/**
 * Progress in which the exercise's recent first typed answers all went wrong, so every step that can be a choice
 * and cannot be built from tiles is one (docs/SESSION.md, "Typing, tiles or choosing"), with `due` items asked
 * first and, when there are any, the exercise's other items seen. `global` adds the global document.
 */
export async function seedChoiceOnly(
  page: Page,
  exerciseId: string,
  due: readonly string[] = [],
  global: Readonly<Record<string, string>> = {},
): Promise<void> {
  await seedStorage(page, {
    ...global,
    [PROGRESS_KEY]: stored({
      xp: 0,
      items: due.length === 0 ? {} : { ...othersSeen(await keyOf(exerciseId), due), ...dueItems(due) },
      rules: {},
      exercises: { [exerciseId]: { plays: 0, last: YESTERDAY, typed: POOR_TYPING } },
    }),
  })
}

/**
 * Progress with `due` items in box 3 and due today, asked first, and the exercise's recent first typed answers all
 * wrong: no such item is typed, and most of them that fit tiles are built from tiles (docs/SESSION.md).
 */
export async function seedTilesFirst(page: Page, exerciseId: string, due: readonly string[]): Promise<void> {
  const items = Object.fromEntries(due.map((key) => [key, { box: 3, due: TODAY, last: YESTERDAY, seen: 2, wrong: 0 }]))
  await seedStorage(page, {
    [PROGRESS_KEY]: stored({ xp: 0, items, rules: {}, exercises: { [exerciseId]: { plays: 0, last: YESTERDAY, typed: POOR_TYPING } } }),
  })
}

/** "Alleen typen" switched on, with `due` items asked first and `totalXp` to spend on tips. */
export async function seedOnlyTyping(page: Page, due: readonly string[] = [], totalXp = 0): Promise<void> {
  await seedStorage(page, {
    [GLOBAL_KEY]: stored({ totalXp, settings: { muted: false, autoSpeak: true, onlyTyping: true } }),
    [PROGRESS_KEY]: stored({ xp: 0, items: dueItems(due), rules: {}, exercises: {} }),
  })
}

/** Keys of the items that can be built from tiles outside a chat, whose sentence the key knows. */
export function tileItems(key: AnswerKey): string[] {
  return key.items.filter((item) => item.interactions.includes('tiles') && !item.interactions.includes('chat')).map((item) => item.key)
}

/** Keys of the items that can be asked as a choice: enough of them fill a round with choices only. */
export function choiceItems(key: AnswerKey): string[] {
  return key.items.filter((item) => item.interactions.includes('choice') || item.interactions.includes('truefalse')).map((item) => item.key)
}

/** Keys of typeable items whose answer has an accent a student could leave off. */
export function accentedTypedItems(key: AnswerKey): string[] {
  return key.items
    .filter((item) => item.interactions.includes('type') && withoutAccents(item.expected) !== item.expected)
    .map((item) => item.key)
}

/** Keys of typeable items shown with an answer prefix in front of the input. */
export function prefixedTypedItems(key: AnswerKey): string[] {
  return key.items.filter((item) => item.interactions.includes('type') && item.answerPrefix !== undefined).map((item) => item.key)
}

export function keyOf(exerciseId: string): Promise<AnswerKey> {
  return answerKey(PROEFWERK.id, exerciseId)
}

/**
 * Answers every step correctly until the summary; `onStep` runs before each answer. Typed steps get the exact
 * answer; a match or sort step is not expected.
 */
export async function playCorrectly(page: Page, key: AnswerKey, onStep?: (state: 'choice' | 'type') => Promise<void>): Promise<void> {
  const c = controls(page)
  for (let step = 0; step < MAX_STEPS; step++) {
    const state = await roundState(page)
    switch (state) {
      case 'summary':
        return
      case 'choice':
      case 'type':
        await onStep?.(state)
        if (state === 'choice') await chooseCorrect(page, key)
        else {
          await c.type.fill(await expectedAnswer(page, key))
          await c.type.press('Enter')
        }
        break
      case 'feedback':
        await c.feedback.click()
        break
      default:
        throw new Error(`unexpected round state ${state}`)
    }
  }
  throw new Error(`the round did not end within ${MAX_STEPS} steps`)
}

/** The states in which the round screen asks for an answer. */
export type AskState = 'choice' | 'type' | 'tiles' | 'match' | 'sort'

/**
 * Answers steps correctly until `stop` returns true for a step, and returns then; a chat step, whose answer the key
 * does not know, is answered with anything and never stopped at. Throws when the round ends first.
 */
export async function playUntil(
  page: Page,
  key: AnswerKey,
  stop: (state: AskState) => Promise<boolean>,
): Promise<AskState> {
  const c = controls(page)
  for (let step = 0; step < MAX_STEPS; step++) {
    const state = await roundState(page)
    if (state === 'summary') throw new Error('the round ended before the step looked for')
    if (state === 'retype') throw new Error('a correct answer led to a retype')
    if (state === 'feedback') {
      await c.feedback.click()
      continue
    }
    if ((state === 'choice' || state === 'tiles') && (await isChatStep(page))) {
      await answerAnything(page, state)
      continue
    }
    if (await stop(state)) return state
    if (state === 'choice') await chooseCorrect(page, key)
    else if (state === 'type') {
      await c.type.fill(await expectedAnswer(page, key))
      await c.type.press('Enter')
    } else throw new Error(`a ${state} step came before the step looked for`)
  }
  throw new Error(`no such step within ${MAX_STEPS} steps`)
}

/** Stops at a typed step whose answer has an accent a student could leave off. */
export function accentStep(page: Page, key: AnswerKey) {
  return async (state: AskState): Promise<boolean> => {
    if (state !== 'type') return false
    const answer = await expectedAnswer(page, key)
    return withoutAccents(answer) !== answer
  }
}

/** The answer of the open question with its accents left off; checks that it is judged "bijna goed". */
export async function answerWithoutAccents(page: Page, key: AnswerKey): Promise<string> {
  const answer = await expectedAnswer(page, key)
  const c = controls(page)
  await c.type.fill(withoutAccents(answer))
  await c.type.press('Enter')
  await expect(page.locator('.feedback .verdict')).toContainText('Bijna goed')
  return answer
}

/**
 * In a round of typed gap steps (the preposition exercise), answers `en` until it is wrong, as in "Je vais en
 * Royaume-Uni.", and checks that the sentence then shows that answer struck through next to the correct one, with
 * the Dutch for screen readers. A gap where `en` is right is answered and passed.
 */
export async function answerGapWrongly(page: Page): Promise<void> {
  const c = controls(page)
  const sentence = page.locator('.question .prompt .main')
  for (let step = 0; step < MAX_STEPS; step++) {
    await expect(sentence.locator('.blank')).toBeVisible()
    await c.type.fill('en')
    await c.type.press('Enter')
    await expect(sentence.locator('.filled, ins').first()).toBeVisible()
    if ((await sentence.locator('del').count()) === 0) {
      await expect(sentence.locator('.right')).toHaveText(/^jouw antwoord, juist: en/)
      await c.feedback.click()
      continue
    }
    await expect(sentence.locator('del')).toHaveText('jouw antwoord: en')
    await expect(sentence.locator('ins')).toHaveText(/^, juist: \S/)
    return
  }
  throw new Error(`no gap without en within ${MAX_STEPS} steps`)
}
