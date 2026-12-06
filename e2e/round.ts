// Reading and answering the steps of a round the way a student does: through the visible controls.
import type { Locator, Page } from '@playwright/test'
import { promptId, resolveAnswer } from './answer-key.ts'
import type { AnswerKey } from './answer-key.ts'
import { auditScreen } from './audit.ts'
import { expect, PROEFWERK } from './fixtures.ts'

const ACCENT_LETTERS = new Set(['é', 'è', 'ê', 'à', 'â', 'ç', 'ù', 'û', 'î', 'ï', 'ô', 'ë', 'œ'])

export function roundHash(exerciseId: string): string {
  return `#/p/${PROEFWERK.schoolyear}/${PROEFWERK.id}/oefen/${exerciseId}`
}

export const homeHash = `#/p/${PROEFWERK.schoolyear}/${PROEFWERK.id}`

/** What the round screen asks for now. */
export type RoundState = 'choice' | 'type' | 'tiles' | 'match' | 'sort' | 'retype' | 'feedback' | 'summary'

export function controls(page: Page) {
  return {
    choice: page.locator('.question .options button.option:enabled').first(),
    type: page.getByRole('textbox', { name: 'Jouw antwoord' }),
    match: page.locator('.question .match'),
    sort: page.locator('.question .sort'),
    tiles: page.locator('.question .tiles'),
    retype: page.getByRole('textbox', { name: 'Typ het juiste antwoord over' }),
    feedback: page.getByRole('button', { name: 'Verder' }),
    summary: page.getByRole('button', { name: 'Nog een ronde' }),
  } satisfies Record<RoundState, Locator>
}

/** Whether the open step is asked in a chat with Coco (a reply's choice or tiles step). */
export async function isChatStep(page: Page): Promise<boolean> {
  return (await page.locator('.question .chat').count()) > 0
}

/** Answers the open choice or tiles step with its first option or tile, right or wrong. */
export async function answerAnything(page: Page, state: 'choice' | 'tiles'): Promise<void> {
  const question = page.locator('.question')
  if (state === 'choice') await question.locator('button.option').first().click()
  else await question.locator('.bank button').first().click()
  await question.getByRole('button', { name: 'Controleer' }).click()
}

/** Waits until the round screen shows a step, feedback or the summary, audits that screen, and says which. */
export async function roundState(page: Page): Promise<RoundState> {
  const c = controls(page)
  // Retype comes before feedback: during a retype the feedback panel is shown but "Verder" is not.
  const order: RoundState[] = ['summary', 'retype', 'feedback', 'match', 'sort', 'tiles', 'type', 'choice']
  await expect(c.summary.or(c.retype).or(c.feedback).or(c.match).or(c.sort).or(c.tiles).or(c.type).or(c.choice).first()).toBeVisible()
  for (const state of order) {
    if (!(await c[state].isVisible())) continue
    await auditScreen(page)
    return state
  }
  throw new Error('the round screen changed while it was read')
}

/** The id of the prompt of the open question, as the answer key knows it. */
export async function shownPromptId(page: Page): Promise<string> {
  const main = page.locator('.question .prompt .main').first()
  const french = main.locator('span[lang]')
  if ((await french.count()) === 0) return promptId((await main.innerText()).trim(), null)
  const cue = main.locator('.cue')
  const cueText = (await cue.count()) === 0 ? null : (await cue.innerText()).trim().replace(/^\((.*)\)$/, '$1')
  return promptId((await french.innerText()).trim(), cueText)
}

/** The texts of the options of the open question, or null when it is typed. */
async function shownOptions(page: Page): Promise<string[] | null> {
  const texts = await page.locator('.question .options button.option .text').allInnerTexts()
  return texts.length === 0 ? null : texts
}

/** The correct answer of the open question, told apart from others with the same prompt by its options. */
export async function expectedAnswer(page: Page, key: AnswerKey): Promise<string> {
  return resolveAnswer(key, await shownPromptId(page), await shownOptions(page))
}

const fold = (text: string) => text.trim().toLocaleLowerCase('fr')

/** Selects the option that is the correct answer and submits it with Controleer. */
export async function chooseCorrect(page: Page, key: AnswerKey): Promise<void> {
  const answer = await expectedAnswer(page, key)
  const options = page.locator('.question .options button.option')
  const texts = (await options.locator('.text').allInnerTexts()).map((text) => text.trim())
  // The exact text first: options can differ in a capital only.
  const exact = texts.indexOf(answer.trim())
  const index = exact !== -1 ? exact : texts.map(fold).indexOf(fold(answer))
  if (index === -1) throw new Error(`no option "${answer}" among ${texts.join(', ')}`)
  await options.nth(index).click()
  await page.locator('.question').getByRole('button', { name: 'Controleer' }).click()
}

/** The text with accents left off, as a student without a French keyboard types it. */
export function withoutAccents(text: string): string {
  return text.normalize('NFD').replace(/\p{Mn}/gu, '').normalize('NFC')
}

/** Types `text` into `input`, entering every accented letter with the accent bar next to it. */
export async function typeWithAccentBar(page: Page, input: Locator, text: string): Promise<void> {
  const bar = page.getByRole('group', { name: 'Letters met accenten' })
  await input.focus()
  for (const char of text) {
    const lower = char.toLocaleLowerCase('fr')
    if (!ACCENT_LETTERS.has(lower)) {
      await page.keyboard.type(char)
      continue
    }
    if (lower !== char) await bar.getByRole('button', { name: 'Hoofdletter' }).click()
    await bar.getByRole('button', { name: char, exact: true }).click()
  }
}
