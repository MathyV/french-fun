// Reading the French aloud. The browser's speechSynthesis is replaced by a recorder, since a headless browser has no
// voices: it lists its voices only after the page loaded, as Chrome does, and logs every speak and cancel.
import type { Page } from '@playwright/test'
import { expect, GLOBAL_KEY, open, PROGRESS_KEY, seedStorage, stored, test, TODAY, YESTERDAY } from './fixtures.ts'
import { controls, expectedAnswer, homeHash, roundHash, typeWithAccentBar } from './round.ts'
import { accentStep, accentedTypedItems, keyOf, othersSeen, playCorrectly, playUntil } from './scenarios.ts'

interface FakeVoice {
  name: string
  lang: string
}

type SpeechCall = { kind: 'speak'; text: string; lang: string; voice: string | null; rate: number } | { kind: 'cancel' }

const DUTCH: FakeVoice = { name: 'Xander', lang: 'nl-NL' }
const CANADIAN: FakeVoice = { name: 'Amélie', lang: 'fr-CA' }
const FRENCH: FakeVoice = { name: 'Thomas', lang: 'fr-FR' }

async function fakeSpeech(page: Page, voices: readonly FakeVoice[]): Promise<void> {
  await page.addInitScript((listed) => {
    const calls: unknown[] = []
    let available: unknown[] = []
    const synth = new EventTarget() as EventTarget & Record<string, unknown>
    synth.getVoices = () => available
    synth.speak = (utterance: { text: string; lang: string; voice: { name: string } | null; rate: number }) =>
      calls.push({ kind: 'speak', text: utterance.text, lang: utterance.lang, voice: utterance.voice?.name ?? null, rate: utterance.rate })
    synth.cancel = () => calls.push({ kind: 'cancel' })
    Object.defineProperty(globalThis, 'speechSynthesis', { value: synth })
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', {
      value: class {
        text: string
        lang = ''
        voice: unknown = null
        rate = 1
        constructor(text: string) {
          this.text = text
        }
      },
    })
    Object.defineProperty(globalThis, 'speechCalls', { value: calls })
    setTimeout(() => {
      available = listed.map((voice) => ({ ...voice, voiceURI: voice.name, localService: true, default: false }))
      synth.dispatchEvent(new Event('voiceschanged'))
    }, 50)
  }, voices)
}

function speechCalls(page: Page): Promise<SpeechCall[]> {
  return page.evaluate(() => (globalThis as unknown as { speechCalls: SpeechCall[] }).speechCalls)
}

function voicesListed(page: Page): Promise<void> {
  return expect.poll(() => page.evaluate(() => (globalThis as unknown as { speechSynthesis: { getVoices(): unknown[] } }).speechSynthesis.getVoices().length)).toBeGreaterThan(0)
}

async function seedTyping(page: Page, settings: { muted: boolean; autoSpeak: boolean }, due: readonly string[]): Promise<void> {
  await seedStorage(page, {
    [GLOBAL_KEY]: stored({ totalXp: 0, settings: { ...settings, onlyTyping: true } }),
    [PROGRESS_KEY]: stored({
      xp: 0,
      items: Object.fromEntries(due.map((key) => [key, { box: 1, due: '2026-10-05', last: '2026-10-04', seen: 1, wrong: 0 }])),
      rules: {},
      exercises: {},
    }),
  })
}

/** Answers the first typed step with an accented answer wrongly and returns its correct answer. */
async function answerWrongly(page: Page): Promise<string> {
  const key = await keyOf('landen-talen')
  await playUntil(page, key, accentStep(page, key))
  const answer = await expectedAnswer(page, key)
  const c = controls(page)
  await c.type.fill('zzz')
  await c.type.press('Enter')
  await expect(c.feedback).toBeVisible()
  return answer
}

test('a wrong answer is read in French by itself, again with Beluister, and stops at Verder', async ({ page }) => {
  await fakeSpeech(page, [DUTCH, CANADIAN, FRENCH])
  const key = await keyOf('landen-talen')
  await seedTyping(page, { muted: false, autoSpeak: true }, accentedTypedItems(key))
  await open(page, roundHash('landen-talen'))
  await voicesListed(page)
  const before = (await speechCalls(page)).length
  const answer = await answerWrongly(page)

  const read = { kind: 'speak', text: answer, lang: 'fr-FR', voice: 'Thomas', rate: 1 }
  // A correct step earlier in the round also read its answer; this step's answer is read once, after a cancel.
  const afterAnswer = (await speechCalls(page)).slice(before)
  expect(afterAnswer.at(-2)).toEqual({ kind: 'cancel' })
  expect(afterAnswer.at(-1)).toEqual(read)
  const beluister = page.locator('.feedback').getByRole('button', { name: 'Beluister' })
  await beluister.click()
  expect((await speechCalls(page)).slice(-2)).toEqual([{ kind: 'cancel' }, read])

  await controls(page).feedback.click()
  await expect(beluister).toBeHidden()
  expect((await speechCalls(page)).at(-1)).toEqual({ kind: 'cancel' })
})

test('muted, nothing is read and there is no Beluister', async ({ page }) => {
  await fakeSpeech(page, [FRENCH])
  const key = await keyOf('landen-talen')
  await seedTyping(page, { muted: true, autoSpeak: true }, accentedTypedItems(key))
  await open(page, roundHash('landen-talen'))
  await voicesListed(page)
  await answerWrongly(page)
  await expect(page.getByRole('button', { name: 'Beluister' })).toHaveCount(0)
  expect((await speechCalls(page)).filter((call) => call.kind === 'speak')).toEqual([])
})

test('with the switch off, the answer is read only with Beluister', async ({ page }) => {
  await fakeSpeech(page, [FRENCH])
  const key = await keyOf('landen-talen')
  await seedTyping(page, { muted: false, autoSpeak: false }, accentedTypedItems(key))
  await open(page, homeHash)
  const toggle = page.getByRole('switch', { name: /Antwoord automatisch voorlezen/ })
  await expect(toggle).not.toBeChecked()
  await toggle.check()
  await toggle.uncheck()
  await page.getByRole('link', { name: /Landen/ }).first().click()

  const answer = await answerWrongly(page)
  expect((await speechCalls(page)).filter((call) => call.kind === 'speak')).toEqual([])
  await page.getByRole('button', { name: 'Beluister' }).click()
  expect((await speechCalls(page)).at(-1)).toEqual({ kind: 'speak', text: answer, lang: 'fr-FR', voice: 'Thomas', rate: 1 })
})

test('without a French voice there is no Beluister and no switch', async ({ page }) => {
  await fakeSpeech(page, [DUTCH])
  const key = await keyOf('landen-talen')
  await seedTyping(page, { muted: false, autoSpeak: true }, accentedTypedItems(key))
  await open(page, homeHash)
  await expect(page.getByRole('switch', { name: /Alleen typen/ })).toBeVisible()
  await expect(page.getByRole('switch', { name: /Antwoord automatisch voorlezen/ })).toHaveCount(0)

  await open(page, roundHash('landen-talen'))
  await voicesListed(page)
  await answerWrongly(page)
  await expect(page.getByRole('button', { name: 'Beluister' })).toHaveCount(0)
  expect((await speechCalls(page)).filter((call) => call.kind === 'speak')).toEqual([])
})

test('a listen step reads the French by itself, again and slower, and shows it written once answered', async ({ page }) => {
  await fakeSpeech(page, [FRENCH])
  const key = await keyOf('landen-talen')
  const listening = key.items.filter((item) => item.interactions.includes('listen')).map((item) => item.key)
  // Items in box 5, due today, with "Alleen typen": every step is typed, and 15% of them are listen steps.
  await seedStorage(page, {
    [GLOBAL_KEY]: stored({ totalXp: 0, settings: { muted: false, autoSpeak: false, onlyTyping: true } }),
    [PROGRESS_KEY]: stored({
      xp: 0,
      items: {
        ...othersSeen(key, listening),
        ...Object.fromEntries(listening.map((k) => [k, { box: 5, due: TODAY, last: YESTERDAY, seen: 6, wrong: 0 }])),
      },
      rules: {},
      exercises: {},
    }),
  })
  await open(page, roundHash('landen-talen'))
  await voicesListed(page)
  const play = page.getByRole('button', { name: 'Speel af' })
  await playUntil(page, key, async (state) => state === 'type' && (await play.isVisible()))

  const answer = await expectedAnswer(page, key)
  const read = { kind: 'speak', text: answer, lang: 'fr-FR', voice: 'Thomas', rate: 1 }
  // "Verder" showed the step and read it in the same click.
  expect((await speechCalls(page)).slice(-2)).toEqual([{ kind: 'cancel' }, read])
  await play.click()
  expect((await speechCalls(page)).slice(-2)).toEqual([{ kind: 'cancel' }, read])
  await page.getByRole('button', { name: 'Langzamer' }).click()
  expect((await speechCalls(page)).at(-1)).toEqual({ ...read, rate: 0.7 })

  const c = controls(page)
  await typeWithAccentBar(page, c.type, answer)
  await c.type.press('Enter')
  await expect(page.locator('.feedback .verdict')).toContainText(/./)
  await expect(page.locator('.question .written')).toContainText(`Zo schrijf je het: ${answer}`)
  await expect(page.locator('.feedback').getByRole('button', { name: 'Beluister' })).toBeVisible()
  await expect(play).toBeHidden()
})

test('muted, a round has no listen step', async ({ page }) => {
  await fakeSpeech(page, [FRENCH])
  const key = await keyOf('landen-talen')
  const listening = key.items.filter((item) => item.interactions.includes('listen')).map((item) => item.key)
  await seedStorage(page, {
    [GLOBAL_KEY]: stored({ totalXp: 0, settings: { muted: true, autoSpeak: false, onlyTyping: true } }),
    [PROGRESS_KEY]: stored({
      xp: 0,
      items: {
        ...othersSeen(key, listening),
        ...Object.fromEntries(listening.map((k) => [k, { box: 5, due: TODAY, last: YESTERDAY, seen: 6, wrong: 0 }])),
      },
      rules: {},
      exercises: {},
    }),
  })
  await open(page, roundHash('landen-talen'))
  await voicesListed(page)
  await playCorrectly(page, key, async () => {
    await expect(page.getByRole('button', { name: 'Speel af' })).toHaveCount(0)
  })
  expect((await speechCalls(page)).filter((call) => call.kind === 'speak')).toEqual([])
})
