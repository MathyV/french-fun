// Screenshots of the main screens for review, at every viewport project, in e2e-screenshots/<project>/.
import { fileURLToPath } from 'node:url'
import type { Page, TestInfo } from '@playwright/test'
import { auditScreen } from './audit.ts'
import { expect, GLOBAL_KEY, open, seedStorage, stored, test } from './fixtures.ts'
import { controls, homeHash, roundHash, roundState, shownPromptId } from './round.ts'
import {
  accentedTypedItems,
  accentStep,
  answerGapWrongly,
  answerWithoutAccents,
  choiceItems,
  keyOf,
  playCorrectly,
  playUntil,
  seedChoiceOnly,
  seedOnlyTyping,
  seedTilesFirst,
  tileItems,
} from './scenarios.ts'

const SCREENSHOTS = fileURLToPath(new URL('../e2e-screenshots/', import.meta.url))

/** Takes the screenshot of a screen and audits it. */
async function shoot(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  await auditScreen(page)
  // Finite animations are fast-forwarded, so the picture shows the screen at rest.
  await page.screenshot({ path: `${SCREENSHOTS}${testInfo.project.name}/${name}.png`, fullPage: true, animations: 'disabled' })
}

test('screenshots: start, proefwerk home, choice step and round summary', async ({ page }, testInfo) => {
  const key = await keyOf('theorie')
  await seedChoiceOnly(page, 'theorie', choiceItems(key))
  await open(page)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await shoot(page, testInfo, '1-start')

  await open(page, homeHash)
  await expect(page.getByRole('heading', { name: 'Oefeningen' })).toBeVisible()
  await shoot(page, testInfo, '2-proefwerk-home')

  await open(page, roundHash('theorie'))
  await expect(controls(page).choice).toBeVisible()
  await shoot(page, testInfo, '3-choice-step')

  await playCorrectly(page, key)
  await shoot(page, testInfo, '6-round-summary')
})

test('screenshots: typed step with feedback', async ({ page }, testInfo) => {
  const key = await keyOf('landen-talen')
  await seedOnlyTyping(page, accentedTypedItems(key))
  await open(page, roundHash('landen-talen'))
  await playUntil(page, key, accentStep(page, key))
  await answerWithoutAccents(page, key)
  await shoot(page, testInfo, '4-typed-step-feedback')
})

test('screenshots: match step', async ({ page }, testInfo) => {
  const key = await keyOf('landen-talen')
  await seedChoiceOnly(page, 'landen-talen')
  await open(page, roundHash('landen-talen'))
  await playUntil(page, key, async (state) => state === 'match')
  await shoot(page, testInfo, '5-match-step')
})

test('screenshots: sort step', async ({ page }, testInfo) => {
  const key = await keyOf('regels-landen')
  await seedChoiceOnly(page, 'regels-landen')
  await open(page, roundHash('regels-landen'))
  await playUntil(page, key, async (state) => state === 'sort')
  await shoot(page, testInfo, '5-sort-step')
})

// Typed prompts whose Dutch announces what the French answer has: an article (een, de or het), a reflexive pronoun.
const announcing = [
  { exercise: 'filmwoorden', item: 'vocab:comedie:nl-fr', prompt: 'een komedie', name: '7-prompt-een' },
  { exercise: 'kleding-weer', item: 'vocab:soleil:nl-fr', prompt: 'de zon', name: '8-prompt-de-het' },
  { exercise: 'routine-werkwoorden', item: 'vocab:se-lever:nl-fr', prompt: 'opstaan (wederkerend)', name: '9-prompt-wederkerend' },
]

for (const shot of announcing) {
  test(`screenshots: typed prompt ${shot.prompt}`, async ({ page }, testInfo) => {
    const key = await keyOf(shot.exercise)
    await seedOnlyTyping(page, [shot.item])
    await open(page, roundHash(shot.exercise))
    await playUntil(page, key, async (state) => state === 'type' && (await shownPromptId(page)) === shot.prompt)
    await shoot(page, testInfo, shot.name)
  })
}

test('screenshots: typed conjugation step', async ({ page }, testInfo) => {
  await seedOnlyTyping(page)
  await open(page, roundHash('wederkerende-werkwoorden'))
  await expect(controls(page).type).toBeVisible()
  await expect(page.getByText('Met het onderwerp erbij.')).toBeVisible()
  await shoot(page, testInfo, '10-conjugation-step')
})

test('screenshots: typed step with both tips', async ({ page }, testInfo) => {
  await seedOnlyTyping(page, [], 100)
  await open(page, roundHash('wederkerende-werkwoorden'))
  await expect(controls(page).type).toBeVisible()
  const hints = page.getByRole('region', { name: 'Tips' })
  await hints.getByRole('button', { name: /^Tip kopen/ }).click()
  await hints.getByRole('button', { name: /^Nog een tip kopen/ }).click()
  await expect(hints.locator('.letters')).toBeVisible()
  await shoot(page, testInfo, '11-typed-step-tips')
})

test('screenshots: tiles step and its feedback', async ({ page }, testInfo) => {
  const exercise = 'spreken-vakantie-verleden'
  const key = await keyOf(exercise)
  await seedTilesFirst(page, exercise, tileItems(key))
  await open(page, roundHash(exercise))
  await playUntil(page, key, async (state) => state === 'tiles')
  const bank = page.locator('.question .bank button')
  for (const _ of [1, 2, 3]) await bank.first().click()
  await shoot(page, testInfo, '12-tiles-step')
  await page.locator('.question').getByRole('button', { name: 'Controleer' }).click()
  await expect(page.locator('.feedback')).toBeVisible()
  await shoot(page, testInfo, '13-tiles-feedback')
})

test('screenshots: wrong gap answer', async ({ page }, testInfo) => {
  await seedOnlyTyping(page)
  await open(page, roundHash('voorzetsels'))
  await answerGapWrongly(page)
  await shoot(page, testInfo, '15-gap-wrong-answer')
})

test('screenshots: badge levels', async ({ page }, testInfo) => {
  const level = (n: number, day: string) => ({ level: n, day })
  const global = {
    totalXp: 1350,
    bestXp: 1400,
    settings: { muted: false, autoSpeak: true, onlyTyping: false },
    daily: null,
    streak: { current: 0, best: 9, last: null },
    badges: {
      earned: {
        rondes: level(3, '2026-10-09'),
        'foutloze-rondes': level(1, '2026-10-01'),
        'juist-op-rij': level(2, '2026-10-03'),
        'vijf-per-uur': level(1, '2026-10-04'),
        'dagen-op-rij': level(2, '2026-10-08'),
        xp: level(3, '2026-10-10'),
      },
      run: { current: 0, best: 37 },
      corrected: 12,
      rounds: 31,
      perfectRounds: 3,
      roundEnds: [],
    },
    quest: null,
    coco: { head: null, eyes: null, neck: null, colour: 'klassiek', dance: 'dansje', background: null },
  }
  await seedStorage(page, { [GLOBAL_KEY]: stored(global, 8) })
  await open(page, homeHash)
  await page.getByRole('button', { name: /^Juist op rij: / }).click()
  await expect(page.getByText(/^Juist op rij: .* Goud: 50 juist op rij \(nu 37\)\.$/)).toBeVisible()
  await shoot(page, testInfo, '20-badge-levels')
  await page
    .getByRole('region', { name: 'Achievements' })
    .screenshot({ path: `${SCREENSHOTS}${testInfo.project.name}/20-badge-levels-grid.png`, animations: 'disabled' })
})

test('screenshots: dressing Coco',async ({ page }, testInfo) => {
  const earned = { 'eerste-ronde': '2026-10-01', 'foutloze-ronde': '2026-10-01', 'tien-op-rij': '2026-10-02', 'xp-500': '2026-10-04' }
  const global = {
    totalXp: 640,
    bestXp: 700,
    settings: { muted: false, autoSpeak: true, onlyTyping: false },
    daily: null,
    streak: { current: 0, best: 3, last: null },
    badges: { earned, run: { current: 0, best: 12 }, corrected: 4, roundEnds: [] },
    quest: null,
    coco: { head: 'baret', eyes: 'zonnebril', neck: 'sjaal', colour: 'munt', dance: 'dansje' },
  }
  await seedStorage(page, { [GLOBAL_KEY]: stored(global, 6) })
  await open(page, homeHash)
  await page.getByRole('button', { name: 'Aankleden' }).click()
  await expect(page.getByRole('region', { name: 'Coco aankleden' })).toBeVisible()
  await shoot(page, testInfo, '14-coco-aankleden')
})

test('screenshots: a background behind Coco', async ({ page }, testInfo) => {
  const level = (value: number) => ({ level: value, day: '2026-11-20' })
  const global = {
    totalXp: 2100,
    bestXp: 2100,
    settings: { muted: false, autoSpeak: true, onlyTyping: false },
    daily: null,
    streak: { current: 0, best: 14, last: null },
    badges: {
      earned: { rondes: level(3), 'foutloze-rondes': level(3), 'juist-op-rij': level(3), 'dagen-op-rij': level(3), xp: level(3) },
      run: { current: 0, best: 60 },
      corrected: 40,
      rounds: 30,
      perfectRounds: 12,
      roundEnds: [],
    },
    quest: null,
    coco: { head: 'baret', eyes: null, neck: 'sjaal', colour: 'klassiek', dance: 'dansje', background: 'weide' },
  }
  await seedStorage(page, { [GLOBAL_KEY]: stored(global, 8) })
  await open(page, homeHash)
  await page.getByRole('button', { name: 'Aankleden' }).click()
  const wardrobe = page.getByRole('region', { name: 'Coco aankleden' })
  await wardrobe.getByRole('button', { name: 'Parijs', exact: true }).click()
  await expect(wardrobe.getByRole('button', { name: 'Parijs', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(wardrobe.getByRole('button', { name: 'Weide', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await shoot(page, testInfo, '22-coco-achtergrond')
  // Coco in front of its background, down to the end of the wardrobe with the section Achtergrond.
  const top = await page.getByRole('button', { name: 'Aankleden' }).boundingBox()
  const panel = await wardrobe.boundingBox()
  if (top === null || panel === null) throw new Error('Coco or the wardrobe is not laid out')
  const viewport = page.viewportSize()?.width ?? 0
  // Bounding boxes are relative to the viewport, a full-page clip to the page.
  const scrolled = await page.evaluate(() => window.scrollY)
  await page.screenshot({
    path: `${SCREENSHOTS}${testInfo.project.name}/22-coco-achtergrond-wardrobe.png`,
    fullPage: true,
    animations: 'disabled',
    clip: { x: 0, y: scrolled + top.y - 8, width: viewport, height: panel.y + panel.height - top.y + 16 },
  })
})
// A reading question of every kind of text, asked early as a due item.
const readings = [
  { item: 'reading:camps-ete:goedkoopst', question: 'Welk kamp is het goedkoopst?', name: '15-reading-ads' },
  { item: 'reading:affiche-fantome:genre', question: 'Wat voor film is Le fantôme du lac?', name: '16-reading-poster' },
  { item: 'reading:carte-portugal:vervoer', question: 'Hoe is Emma naar Portugal gereisd?', name: '17-reading-message' },
  { item: 'reading:infographie-matin:douche', question: 'Hoe lang duurt je douche best volgens de infographic?', name: '18-reading-infographic' },
  { item: 'reading:questionnaire-lucas:met-wie', question: 'Met wie gaat Lucas graag op vakantie?', name: '19-reading-questionnaire' },
]

for (const shot of readings) {
  test(`screenshots: reading question ${shot.item}`, async ({ page }, testInfo) => {
    const key = await keyOf('lezen')
    await seedChoiceOnly(page, 'lezen', [shot.item])
    await open(page, roundHash('lezen'))
    await playUntil(page, key, async (state) => state === 'choice' && (await shownPromptId(page)) === shot.question)
    await expect(page.getByRole('region', { name: 'Tekst' })).toBeVisible()
    await shoot(page, testInfo, shot.name)
  })
}

test('screenshots: a wrong preposition with the rule applied, steps closed and open', async ({ page }, testInfo) => {
  await seedOnlyTyping(page, ['prep:royaume-uni:to'])
  await open(page, roundHash('voorzetsels'))
  // The answer key does not know gap prompts: the other gaps get a filler answer until Royaume-Uni is asked.
  const c = controls(page)
  for (;;) {
    const state = await roundState(page)
    if (state === 'feedback') {
      await c.feedback.click()
      continue
    }
    if (state !== 'type') throw new Error(`the round reached ${state} before Royaume-Uni was asked`)
    const found = (await page.locator('.question .prompt').innerText()).includes('Royaume-Uni')
    await c.type.fill(found ? 'en' : 'à')
    await c.type.press('Enter')
    if (found) break
  }
  const feedback = page.locator('.feedback')
  await expect(feedback.getByText('Royaume-Uni eindigt niet op -e, dus het is mannelijk: au Royaume-Uni.')).toBeVisible()
  const steps = feedback.locator('details.steps')
  await expect(steps).not.toHaveAttribute('open')
  await shoot(page, testInfo, '20-applied-explanation')
  await steps.locator('summary').focus()
  await page.keyboard.press('Enter')
  await expect(steps).toHaveAttribute('open')
  await shoot(page, testInfo, '21-applied-explanation-steps')

  // The French words of the Dutch explanation and of the rule card are italic and marked as French.
  await expect(feedback.locator('.explanation i[lang="fr"]')).toHaveText(['Royaume-Uni', '-e', 'au Royaume-Uni'])
  await steps.locator('summary').click()
  await feedback.getByRole('button', { name: 'Meer uitleg' }).click()
  const card = feedback.locator('.cards article')
  await expect(card).toBeVisible()
  await expect(card.locator('p i[lang="fr"]').first()).toBeVisible()
  await shoot(page, testInfo, '22-applied-explanation-card')
})

test('screenshots: the shop in Coco aankleden, trying on and with a title', async ({ page }, testInfo) => {
  const global = {
    totalXp: 5200,
    bestXp: 5200,
    settings: { muted: true, autoSpeak: false, onlyTyping: false },
    daily: null,
    streak: { current: 0, best: 0, last: null },
    badges: { earned: {}, run: { current: 0, best: 0 }, corrected: 0, rounds: 0, perfectRounds: 0, roundEnds: [] },
    quest: null,
    coco: { head: 'kepie', eyes: null, neck: 'ketting', colour: 'nacht', dance: 'breakdance', background: 'mont-saint-michel', title: 'roi-des-verbes' },
    bought: ['kepie', 'ketting', 'nacht', 'breakdance', 'mont-saint-michel', 'roi-des-verbes'],
  }
  await seedStorage(page, { [GLOBAL_KEY]: stored(global, 9) })
  await open(page, homeHash)
  await shoot(page, testInfo, '23-coco-titel')
  await page.getByRole('button', { name: 'Aankleden' }).click()
  await page.getByRole('button', { name: /^Bonnet\W+te koop voor 1600 XP$/ }).click()
  await expect(page.getByRole('group', { name: 'Passen: Bonnet' })).toBeVisible()
  await page.screenshot({ path: `${SCREENSHOTS}${testInfo.project.name}/24-winkel-passen.png`, animations: 'disabled' })
  await shoot(page, testInfo, '25-winkel')
})
