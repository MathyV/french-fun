import type { Locator, Page } from '@playwright/test'
import { expect, GLOBAL_KEY, open, PROEFWERK, PROGRESS_KEY, seedStorage, stored, test, TODAY, YESTERDAY } from './fixtures.ts'
import { mergeKeys, replyAnswers } from './answer-key.ts'
import { auditScreen } from './audit.ts'
import { VERDICT_PHRASES } from '../src/ui/feedback/messages.ts'
import { joinTiles, tokenise } from '../src/core/generators/tiles.ts'
import { PHRASES } from '../src/ui/mascot/mascot.ts'
import {
  answerAnything,
  chooseCorrect,
  controls,
  expectedAnswer,
  homeHash,
  isChatStep,
  roundHash,
  roundState,
  shownPromptId,
  typeWithAccentBar,
} from './round.ts'
import {
  accentedTypedItems,
  accentStep,
  answerGapWrongly,
  answerWithoutAccents,
  choiceItems,
  keyOf,
  playCorrectly,
  playUntil,
  prefixedTypedItems,
  seedChoiceOnly,
  seedOnlyTyping,
  seedTilesFirst,
  tileItems,
} from './scenarios.ts'

test('the start screen leads to the proefwerk home', async ({ page }) => {
  await open(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Kies een proefwerk' })).toBeVisible()
  await auditScreen(page)
  await page.getByRole('link', { name: /Proefwerk 1/ }).click()

  await expect(page).toHaveURL(new RegExp(`${homeHash}$`))
  await expect(page.getByRole('heading', { level: 1, name: /Proefwerk 1/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Oefeningen' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Theorie-quiz/ })).toBeVisible()
  await expect(page.getByRole('switch', { name: /Alleen typen/ })).not.toBeChecked()
  await auditScreen(page)
})

test('the proefwerk-wide Mannelijk of vrouwelijk? exercise shows for every topic with enough of its nouns', async ({ page }) => {
  await open(page, homeHash)
  const tile = page.getByRole('link', { name: /Mannelijk of vrouwelijk\?/ })
  await expect(tile).toBeVisible()
  await page.getByRole('button', { name: /^Ik kan kleding en het weer benoemen/ }).click()
  await expect(tile).toBeVisible()
  // The topic has one noun: too few for a round of it.
  await page.getByRole('button', { name: /^Ik kan zeggen of ik een film wel of niet wil zien/ }).click()
  await expect(page.getByRole('link', { name: /Wil je die film zien\?/ })).toBeVisible()
  await expect(tile).toBeHidden()
})

test('a round answered with multiple choice ends in a summary', async ({ page }) => {
  const key = await keyOf('theorie')
  await seedChoiceOnly(page, 'theorie', choiceItems(key))
  await open(page, roundHash('theorie'))
  let steps = 0
  await playCorrectly(page, key, async (state) => {
    expect(state).toBe('choice')
    steps++
  })

  expect(steps).toBeGreaterThan(0)
  await expect(page.getByRole('heading', { level: 1, name: 'Super!' })).toBeVisible()
  await expect(page.getByText(`${steps} van de ${steps}`)).toBeVisible()
  await page.getByRole('button', { name: 'Terug naar het overzicht' }).click()
  await expect(page).toHaveURL(new RegExp(`${homeHash}$`))
})

test('a reading round shows the text above every question', async ({ page }) => {
  const key = await keyOf('lezen')
  await open(page, roundHash('lezen'))
  const text = page.getByRole('region', { name: 'Tekst' })
  const states = new Set<string>()
  await playCorrectly(page, key, async (state) => {
    states.add(state)
    await expect(text).toBeVisible()
    await expect(text.getByRole('heading', { level: 2 })).toBeVisible()
    // The question follows the text, so it is in view right under the panel.
    const panel = await text.boundingBox()
    const question = await page.locator('.question .prompt .main.question').boundingBox()
    expect(panel !== null && question !== null && question.y >= panel.y + panel.height).toBe(true)
  })
  await expect(page.getByRole('heading', { level: 1, name: 'Super!' })).toBeVisible()
  expect(states.has('choice')).toBe(true)
})

test('a reading text stays visible next to the feedback', async ({ page }) => {
  const key = await keyOf('lezen')
  await open(page, roundHash('lezen'))
  await playUntil(page, key, async () => true)
  const c = controls(page)
  if ((await roundState(page)) === 'type') {
    await c.type.fill(await expectedAnswer(page, key))
    await c.type.press('Enter')
  } else await chooseCorrect(page, key)
  await expect(c.feedback).toBeVisible()
  await expect(page.getByRole('region', { name: 'Tekst' })).toBeVisible()
})

/** Presses Tab and asserts that the element it reaches shows a focus indicator; returns that element's text. */
async function tabVisibly(page: Page): Promise<string> {
  await page.keyboard.press('Tab')
  const focused = await page.evaluate(() => {
    const element = document.activeElement
    if (element === null || element === document.body) return null
    const style = getComputedStyle(element)
    const ring = (style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0) || style.boxShadow !== 'none'
    return { text: `${element.tagName.toLowerCase()} "${(element.textContent ?? '').trim().slice(0, 30)}"`, ring, visible: element.matches(':focus-visible') }
  })
  expect(focused, 'Tab reaches an element').not.toBeNull()
  expect(focused, 'focus indicator').toMatchObject({ ring: true, visible: true })
  return focused?.text ?? ''
}

test('a round is played with the keyboard alone, with visible focus, and every verdict is announced', async ({ page }) => {
  const key = await keyOf('theorie')
  await seedChoiceOnly(page, 'theorie', choiceItems(key))
  await open(page, roundHash('theorie'))
  const announcer = page.locator('.announcer')
  const radios = page.locator('.question').getByRole('radio')
  for (const step of [1, 2, 3]) {
    await expect(page.getByRole('region', { name: new RegExp(`^Vraag ${step} van`) })).toBeVisible()
    await expect(announcer).toHaveText('')
    // From the top of the page through the header and the round's controls to the options.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
    let guard = 0
    while (!(await radios.evaluateAll((all) => all.includes(document.activeElement as HTMLElement)))) {
      await tabVisibly(page)
      if (++guard > 15) throw new Error('Tab does not reach the options')
    }
    // Down selects the first option, the second Down the next one.
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    await expect(radios.nth(1)).toBeFocused()
    await expect(radios.nth(1)).toBeChecked()
    expect(await tabVisibly(page)).toContain('Controleer')
    await page.keyboard.press('Enter')

    const continueButton = page.getByRole('button', { name: 'Verder' })
    await expect(continueButton).toBeFocused()
    const verdict = (await page.locator('.feedback .verdict').innerText()).replace(/^\S+\s*/, '').trim()
    await expect(announcer).toHaveText(verdict)
    await page.keyboard.press('Enter')
  }
})

test('a tapped option is only selected until Controleer submits it', async ({ page }) => {
  const key = await keyOf('theorie')
  await seedChoiceOnly(page, 'theorie', choiceItems(key))
  await open(page, roundHash('theorie'))
  const question = page.locator('.question')
  const radios = question.getByRole('radio')
  const submit = question.getByRole('button', { name: 'Controleer' })
  await expect(radios.first()).toBeVisible()
  await expect(submit).toBeDisabled()

  await radios.nth(0).click()
  await expect(radios.nth(0)).toBeChecked()
  await expect(submit).toBeEnabled()
  await radios.nth(1).click()
  await expect(radios.nth(0)).not.toBeChecked()
  await expect(radios.nth(1)).toBeChecked()
  await expect(radios.nth(1)).toBeEnabled()

  await page.keyboard.press('1')
  await expect(radios.nth(0)).toBeChecked()
  await page.keyboard.press('Enter')
  await expect(radios.nth(0)).toBeDisabled()
})

test('XP and progress persist after a reload', async ({ page }) => {
  await seedChoiceOnly(page, 'theorie')
  const key = await keyOf('theorie')
  await open(page, homeHash)
  const xp = page.locator('.xp-total')
  const overall = page.locator('.overall-button .progress')
  await expect(xp).toHaveText(/\b0 XP/)
  await expect(overall).toHaveText('0%')

  await page.getByRole('link', { name: /Theorie-quiz/ }).click()
  await playCorrectly(page, key)
  await page.getByRole('button', { name: 'Terug naar het overzicht' }).click()

  const earned = await xpOf(xp)
  const percent = (await overall.innerText()).trim()
  expect(earned).toBeGreaterThan(0)
  expect(percent).not.toBe('0%')
  expect(await fillWidth(page)).toBeGreaterThan(0)

  await page.reload()
  await expect(overall).toHaveText(percent)
  expect(await xpOf(xp)).toBe(earned)
  expect(await fillWidth(page)).toBeGreaterThan(0)
})

test('the round that reaches the daily goal extends the streak', async ({ page }) => {
  const key = await keyOf('theorie')
  const global = {
    totalXp: 300,
    settings: { muted: false, autoSpeak: true, onlyTyping: false },
    daily: { day: TODAY, xp: 55 },
    streak: { current: 2, best: 2, last: YESTERDAY },
  }
  await seedChoiceOnly(page, 'theorie', choiceItems(key), { [GLOBAL_KEY]: stored(global, 3) })
  await open(page, homeHash)
  await expect(page.getByText('Dagdoel: 55 van 60 XP.')).toBeAttached()
  await expect(page.getByText('Reeks: 2 dagen op rij.')).toBeAttached()

  await page.getByRole('link', { name: /Theorie-quiz/ }).click()
  await playCorrectly(page, key)
  await expect(page.getByText('Dagdoel gehaald! 3 dagen op rij: je langste reeks ooit!')).toBeVisible()

  await page.getByRole('button', { name: 'Terug naar het overzicht' }).click()
  await expect(page.getByText(/^Dagdoel gehaald: \d+ van 60 XP\.$/)).toBeAttached()
  await expect(page.getByText('Reeks: 3 dagen op rij.')).toBeAttached()
})

test('a perfect round completes the daily quest of the day, with its reward', async ({ page }) => {
  // On 12 October 2026 the days come to the quest "foutloos": a round without mistakes.
  await page.clock.setFixedTime(new Date('2026-10-12T10:00:00+02:00'))
  const key = await keyOf('theorie')
  // The badges this round would earn are earned already, and the XP badge puts the highest total past what the round
  // could unlock for Coco (migration to version 6), so Coco speaks about the quest.
  const global = {
    totalXp: 0,
    settings: { muted: false, autoSpeak: true, onlyTyping: false },
    daily: null,
    streak: { current: 0, best: 0, last: null },
    badges: {
      earned: { 'eerste-ronde': YESTERDAY, 'foutloze-ronde': YESTERDAY, 'tien-op-rij': YESTERDAY, 'xp-100': YESTERDAY, 'xp-500': YESTERDAY, 'xp-1000': YESTERDAY },
      run: { current: 0, best: 10 },
      corrected: 0,
      roundEnds: [],
    },
  }
  await seedChoiceOnly(page, 'theorie', choiceItems(key), { [GLOBAL_KEY]: stored(global, 4) })
  await open(page, homeHash)
  const quest = page.locator('.daily-quest')
  await expect(quest).toContainText('Speel een ronde zonder fouten')
  await expect(quest).toContainText('0/1')
  await expect(page.getByText('Dagopdracht: Speel een ronde zonder fouten. 0 van 1, beloning 20 XP.')).toBeAttached()
  await auditScreen(page)

  await page.getByRole('link', { name: /Theorie-quiz/ }).click()
  await playCorrectly(page, key)
  await expect(page.getByText('Dagopdracht voltooid! +20 XP extra.')).toBeVisible()
  await expect(page.locator('.bubble')).toHaveText(new RegExp(`^(${PHRASES.quest.map(escape).join('|')})$`))
  const earned = Number(/\+(\d+) XP/.exec(await page.locator('.figures').innerText())?.[1])

  await page.getByRole('button', { name: 'Terug naar het overzicht' }).click()
  await expect(quest).toContainText('✓ Gehaald! +20 XP')
  await expect(page.getByText('Dagopdracht: Speel een ronde zonder fouten. Gehaald, +20 XP verdiend.')).toBeAttached()
  await auditScreen(page)
  expect(await xpOf(page.locator('.xp-total'))).toBe(earned + 20)
})

test('the first finished round earns a badge, announced in the summary and shown on the home', async ({ page }) => {
  const key = await keyOf('theorie')
  await seedChoiceOnly(page, 'theorie', choiceItems(key))
  await open(page, homeHash)
  const badge = page.getByRole('button', { name: /^Rondes: / })
  await expect(badge).toHaveAccessibleName('Rondes: nog niet behaald, 0 van 1 voor brons')

  await page.getByRole('link', { name: /Theorie-quiz/ }).click()
  await playCorrectly(page, key)
  const announced = page.locator('.summary .badges')
  await expect(announced.getByRole('heading', { name: 'Nieuw behaald!' })).toBeVisible()
  await expect(announced.getByRole('listitem')).toContainText(['Rondes (brons)', 'Foutloze rondes (brons)'])

  await page.getByRole('button', { name: 'Terug naar het overzicht' }).click()
  await expect(badge).toHaveAccessibleName('Rondes: brons, 1 van 10 voor zilver')
  await expect(badge).toContainText('1/10')
  await expect(page.getByRole('button', { name: '5 rondes per uur: nog niet behaald' })).toBeVisible()
  await badge.click()
  await expect(badge).toHaveAttribute('aria-expanded', 'true')
  await expect(
    page.getByText('Rondes: Rondes helemaal uitgespeeld, over alle proefwerken samen. Brons behaald op 5 oktober 2026. Zilver: 10 rondes uitgespeeld (nu 1).'),
  ).toBeVisible()
  await auditScreen(page)
  // The badges are no topic filters: every exercise stays listed.
  await expect(page.locator('.overall-button')).toHaveAttribute('aria-pressed', 'true')
})

test('the first round unlocks the beret, which Coco then wears everywhere', async ({ page }) => {
  const key = await keyOf('theorie')
  await seedChoiceOnly(page, 'theorie', choiceItems(key))
  await open(page, roundHash('theorie'))
  await playCorrectly(page, key)
  await expect(page.locator('.summary .unlocked')).toContainText('Nieuw voor Coco: de baret')
  await expect(page.locator('.bubble')).toHaveText(new RegExp(`^(${PHRASES.unlock.map(escape).join('|')})$`))
  await expect(page.locator('.coco')).toHaveClass(/mood-celebrating/)

  await page.getByRole('button', { name: 'Terug naar het overzicht' }).click()
  const dress = page.getByRole('button', { name: 'Aankleden' })
  await expect(dress).toHaveAttribute('aria-expanded', 'false')
  await dress.click()
  const wardrobe = page.getByRole('region', { name: 'Coco aankleden' })
  await expect(wardrobe).toBeVisible()
  // A locked item is no button and says what unlocks it.
  await expect(wardrobe.getByRole('button', { name: 'Kroon' })).toHaveCount(0)
  await expect(wardrobe.getByText('Achievement: Dagen op rij (zilver)')).toBeVisible()
  await auditScreen(page)

  const beret = wardrobe.getByRole('button', { name: 'Baret' })
  await expect(beret).toHaveAttribute('aria-pressed', 'false')
  await beret.click()
  await expect(beret).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.greeting [data-anchor="head"] *')).not.toHaveCount(0)
  const global = await page.evaluate((storageKey) => JSON.parse(localStorage.getItem(storageKey) ?? 'null'), GLOBAL_KEY)
  expect(global.data.coco.head).toBe('baret')

  await wardrobe.getByRole('button', { name: 'Klaar' }).click()
  await expect(wardrobe).toBeHidden()
  await expect(dress).toBeFocused()
  await page.getByRole('link', { name: /Theorie-quiz/ }).click()
  await expect(page.locator('[data-anchor="head"] *')).not.toHaveCount(0)
})

test('a never played exercise shows the x2 Ontdekbonus on its tile and in the round, until it is played', async ({ page }) => {
  const key = await keyOf('theorie')
  await seedChoiceOnly(page, 'theorie', choiceItems(key))
  await open(page, homeHash)
  const tile = page.getByRole('link', { name: /Theorie-quiz/ })
  await expect(tile).toHaveAccessibleName(/Ontdekbonus: dubbele XP/)
  await expect(tile.locator('.discovery [aria-hidden="true"]')).toHaveText('×2')

  await tile.click()
  await expect(page.locator('.pills').getByText('Ontdekbonus: dubbele XP')).toBeAttached()
  await playCorrectly(page, key)
  await expect(page.getByText(/waarvan \d+ XP bonus/)).toBeVisible()

  await page.getByRole('button', { name: 'Terug naar het overzicht' }).click()
  await expect(tile).not.toHaveAccessibleName(/Ontdekbonus/)
})

test('an answer without its accent is bijna goed and is retyped with the accent bar', async ({ page }) => {
  const key = await keyOf('landen-talen')
  await seedOnlyTyping(page, accentedTypedItems(key))
  await open(page, roundHash('landen-talen'))
  await playUntil(page, key, accentStep(page, key))
  const answer = await answerWithoutAccents(page, key)

  const c = controls(page)
  await expect(c.feedback).toBeHidden()
  // An accent error diagnoses no rule, so there are no rule cards to open.
  await expect(page.getByRole('button', { name: 'Meer uitleg' })).toHaveCount(0)
  await expect(page.locator('.feedback .cards')).toHaveCount(0)

  await typeWithAccentBar(page, c.retype, answer)
  await expect(c.retype).toHaveValue(answer)
  await page.locator('.retype').getByRole('button', { name: 'Controleer' }).click()
  await c.feedback.click()
  await expect(page.locator('.feedback')).toBeHidden()
})

test('a wrong gap answer stays in the sentence, struck through next to the correct one', async ({ page }) => {
  await seedOnlyTyping(page)
  await open(page, roundHash('voorzetsels'))
  await answerGapWrongly(page)

  // The sentence shows both answers, so the feedback does not compare them again.
  await expect(page.locator('.feedback .diff')).toHaveCount(0)
})

test('a typed question with a fixed subject takes only the rest of the answer', async ({ page }) => {
  const key = await keyOf('theorie')
  const due = prefixedTypedItems(key)
  expect(due.length).toBeGreaterThan(0)
  await seedOnlyTyping(page, due)
  await open(page, roundHash('theorie'))
  const prefix = page.locator('.question .type .prefix')
  await playUntil(page, key, async (state) => state === 'type' && (await prefix.isVisible()))

  const answer = await expectedAnswer(page, key)
  const shown = (await prefix.innerText()).trim()
  expect(answer.startsWith(`${shown} `)).toBe(true)
  const c = controls(page)
  await expect(prefix).toHaveAttribute('lang', 'fr')
  await expect(c.type).toHaveAccessibleDescription(`Begint met ${shown}`)
  await c.type.fill(answer.slice(shown.length + 1))
  await c.type.press('Enter')
  await expect(page.locator('.feedback.goed')).toBeVisible()
  await expect(page.locator('.feedback .verdict')).toContainText(new RegExp(VERDICT_PHRASES.goed.map(escape).join('|')))
})

test('both tips of a typed question are bought with XP, and the answer then earns none', async ({ page }) => {
  const key = await keyOf('landen-talen')
  await seedOnlyTyping(page, [], 100)
  await open(page, roundHash('landen-talen'))
  await playUntil(page, key, async (state) => state === 'type')
  const c = controls(page)
  const xp = page.locator('.xp-total')
  const start = await xpOf(xp)
  const hints = page.getByRole('region', { name: 'Tips' })

  const first = hints.getByRole('button', { name: /^Tip kopen \(−\d+ XP\)$/ })
  const firstCost = Number(/(\d+) XP/.exec(await first.innerText())?.[1])
  await first.click()
  await expect(hints.getByRole('heading', { name: 'Tip' })).toBeVisible()
  await expect.poll(() => xpOf(xp)).toBe(start - firstCost)

  const second = hints.getByRole('button', { name: /^Nog een tip kopen \(−\d+ XP\)$/ })
  const secondCost = Number(/(\d+) XP/.exec(await second.innerText())?.[1])
  await second.click()
  await expect(hints.getByRole('button')).toHaveCount(0)
  await expect.poll(() => xpOf(xp)).toBe(start - firstCost - secondCost)

  const answer = await expectedAnswer(page, key)
  const masked = (await hints.locator('.letters').innerText()).trim()
  expect(masked).toContain('_')
  expect(masked[0]).toBe(answer[0])
  expect(masked.length).toBe(answer.length)
  // The tips sit below the input: the input keeps its place in the viewport.
  await expect(c.type).toBeInViewport()

  await c.type.fill(answer)
  await c.type.press('Enter')
  await expect(page.locator('.feedback.goed')).toBeVisible()
  await expect(page.locator('p.xp')).toHaveCount(0)
  expect(await xpOf(xp)).toBe(start - firstCost - secondCost)
})

test('a tip cannot be bought without enough XP', async ({ page }) => {
  await seedChoiceOnly(page, 'theorie')
  await open(page, roundHash('theorie'))
  const hints = page.getByRole('region', { name: 'Tips' })
  const buy = hints.getByRole('button', { name: /^Tip kopen/ })
  await expect(buy).toBeDisabled()
  await expect(buy).toHaveAccessibleDescription(/te weinig XP/)
})

test('a match step takes pairs by drag and drop and by tapping', async ({ page }, testInfo) => {
  await seedChoiceOnly(page, 'landen-talen')
  const key = await keyOf('landen-talen')
  await open(page, roundHash('landen-talen'))
  await playUntil(page, key, async (state) => state === 'match')

  const slots = page.locator('.question .slots > li')
  const words = (await slots.locator('.word').allInnerTexts()).map((word) => word.trim())
  expect(words.length).toBeGreaterThanOrEqual(4)
  const card = (slot: number) => {
    const right = key.pairs.get(words[slot])
    if (right === undefined) throw new Error(`the answer key has no single pair for "${words[slot]}"`)
    return page.locator('.question .pool button[data-card]').filter({ hasText: new RegExp(`^\\s*${escape(right)}\\s*$`) })
  }

  for (const slot of [0, 1]) await dragTo(page, card(slot), slots.nth(slot))
  const tap = testInfo.project.use.hasTouch === true
  for (const slot of words.keys()) {
    if (slot < 2) continue
    const target = page.locator(`.question [data-slot="${slot}"]`)
    if (tap) {
      await card(slot).tap()
      await target.tap()
    } else {
      await card(slot).click()
      await target.click()
    }
  }
  await expect(page.locator('.question .pool button[data-card]')).toHaveCount(0)

  await page.getByRole('button', { name: 'Controleer' }).click()
  await expect(page.locator('.match-done').getByText('Alle paren goed!')).toBeVisible()
  await expect(page.locator('.announcer')).toHaveText('Alle paren goed!')
  await expect(slots.getByText('Goed')).toHaveCount(words.length)
  await page.getByRole('button', { name: 'Verder' }).click()
})

test('"Mijn fouten" lists a missed rule, opens its card and practises it over several exercises', async ({ page }) => {
  const missed = { box: 1, due: TODAY, last: TODAY, wrong: 2, right: 0 }
  await seedStorage(page, { [PROGRESS_KEY]: stored({ xp: 0, items: {}, rules: { 'noun-plural-only': missed }, exercises: {} }) })
  await open(page, homeHash)

  const section = page.getByRole('region', { name: 'Mijn fouten' })
  await expect(section).toBeVisible()
  await expect(section.getByRole('listitem')).toHaveCount(1)
  await expect(section.getByText('2 keer fout')).toBeAttached()
  const title = section.getByRole('button', { name: 'Woorden die altijd meervoud zijn' })
  await expect(title).toHaveAttribute('aria-expanded', 'false')
  await title.click()
  await expect(title).toHaveAttribute('aria-expanded', 'true')
  await expect(section.getByText(/Sommige woorden staan in het Frans altijd in het meervoud/)).toBeVisible()
  await auditScreen(page)

  await section.getByRole('link', { name: 'Oefen dit' }).click()
  await expect(page).toHaveURL(new RegExp(`${escape(homeHash)}/regel/noun-plural-only$`))
  await expect(page.getByRole('heading', { level: 1, name: /Oefen dit/ })).toContainText('Woorden die altijd meervoud zijn')
  await playCorrectly(page, mergeKeys([await keyOf('kleding-weer'), await keyOf('theorie')]))
  // The rule's 6 items and 4 contrast items of the same exercises.
  await expect(page.getByText('10 van de 10')).toBeVisible()

  const progress = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), PROGRESS_KEY)
  const asked = Object.keys(progress.data.items)
  expect(asked.length).toBe(10)
  expect(asked.some((key) => key.startsWith('theory:'))).toBe(true)
  expect(asked.some((key) => !key.startsWith('theory:'))).toBe(true)
  // A rule round is no exercise's play.
  for (const exercise of Object.values(progress.data.exercises)) expect(exercise).toMatchObject({ plays: 0 })
})

test('Mix asks the due items of the exercises of the selected topic first and counts no exercise play', async ({ page }) => {
  const landen = await keyOf('landen-talen')
  // The true/false questions of the topic: its choices differ in letter case only, which the answer key cannot tell apart.
  const theory = ['theory:er1-hoofdletter-taal', 'theory:er1-hoofdletter-allemand']
  const due = [...landen.items.slice(0, 8).map((item) => item.key), ...theory]
  const dueItem = { box: 1, due: TODAY, last: YESTERDAY, seen: 1, wrong: 0 }
  await seedStorage(page, {
    [PROGRESS_KEY]: stored({ xp: 0, items: Object.fromEntries(due.map((key) => [key, dueItem])), rules: {}, exercises: {} }),
  })
  await open(page, homeHash)
  await page.getByRole('button', { name: /^Ik kan landen, nationaliteiten en talen benoemen\./ }).click()
  await auditScreen(page)
  await page.getByRole('link', { name: /Mix: een beetje van alles/ }).click()
  await expect(page).toHaveURL(new RegExp(`${escape(homeHash)}/mix\\?onderwerp=d1-er1-landen$`))
  await expect(page.getByRole('heading', { level: 1, name: /Mix/ })).toContainText('Ik kan landen, nationaliteiten en talen benoemen')
  await playCorrectly(page, mergeKeys([landen, await keyOf('theorie')]))
  await expect(page.getByText('10 van de 10')).toBeVisible()

  const progress = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), PROGRESS_KEY)
  for (const key of due) expect(progress.data.items[key], key).toMatchObject({ box: 2, seen: 2 })
  expect(Object.keys(progress.data.items).sort()).toEqual([...due].sort())
  // A mix round is no exercise's play.
  for (const exercise of Object.values(progress.data.exercises)) expect(exercise).toMatchObject({ plays: 0 })
})

test('"Mijn fouten" is hidden while no rule went wrong', async ({ page }) => {
  await open(page, homeHash)
  await expect(page.getByRole('heading', { name: 'Oefeningen' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Mijn fouten' })).toHaveCount(0)
})

test('a sort step takes cards by drag and drop, by tapping and by keyboard, and explains a wrong card', async ({ page }, testInfo) => {
  await seedChoiceOnly(page, 'regels-landen')
  const key = await keyOf('regels-landen')
  await open(page, roundHash('regels-landen'))
  await playUntil(page, key, async (state) => state === 'sort')

  const question = page.locator('.question')
  const pool = question.locator('.pool button[data-card]')
  const cards = (await pool.allInnerTexts()).map((text) => text.trim())
  expect(cards.length).toBeGreaterThanOrEqual(4)
  const groupOf = (card: string) => {
    const label = key.groups.get(card)
    if (label === undefined) throw new Error(`the answer key has no single group for "${card}"`)
    return label
  }
  const labels = (await question.locator('.group-label').allInnerTexts()).map((text) => text.trim())
  const group = (label: string) => question.getByRole('region', { name: label, exact: true })
  const cardButton = (card: string) => question.locator('button[data-card]').filter({ hasText: new RegExp(`^\\s*${escape(card)}\\s*$`) })
  const wrongLabel = labels.find((label) => label !== groupOf(cards[0]))
  if (wrongLabel === undefined) throw new Error('a sort step has at least two groups')

  // The first card by drag and drop, into a wrong group on purpose; the others into their own groups.
  await dragTo(page, cardButton(cards[0]), group(wrongLabel))
  await expect(group(wrongLabel).locator('button[data-card]')).toHaveText([cards[0]])
  const tap = testInfo.project.use.hasTouch === true
  for (const card of cards.slice(1, -1)) {
    if (tap) {
      await cardButton(card).tap()
      await group(groupOf(card)).locator('.group-label').tap()
    } else {
      await cardButton(card).click()
      await group(groupOf(card)).locator('.group-label').click()
    }
  }
  // The last card with the keyboard: Enter picks it up and moves the focus to the first group; Enter on a group places it.
  const last = cards[cards.length - 1]
  await cardButton(last).focus()
  await page.keyboard.press('Enter')
  await expect(question.locator('.group-label').first()).toBeFocused()
  await group(groupOf(last)).locator('.group-label').focus()
  await page.keyboard.press('Enter')
  await expect(pool).toHaveCount(0)

  await page.getByRole('button', { name: 'Controleer' }).click()
  const verdict = `${cards.length - 1} van de ${cards.length} kaarten in de juiste groep.`
  await expect(page.locator('.sort-done').getByText(verdict)).toBeVisible()
  await expect(page.locator('.announcer')).toHaveText(verdict)
  await expect(question.locator('.result.ok')).toHaveCount(cards.length - 1)
  const wrong = question.locator('.result.wrong')
  await expect(wrong).toContainText(cards[0])
  await expect(wrong).toContainText(`Hoort bij: ${groupOf(cards[0])}`)
  await page.getByRole('button', { name: 'Meer uitleg' }).click()
  await expect(page.locator('.sort-done .rule').first()).toBeVisible()
  await page.getByRole('button', { name: 'Verder' }).click()
})

/**
 * Opens a round that builds sentences from tiles and answers every step with anything until a tiles step (outside a
 * chat) whose single sentence the key knows shows; returns that sentence.
 */
async function openKnownTilesStep(page: Page): Promise<string> {
  const exercise = 'spreken-vakantie-verleden'
  const key = await keyOf(exercise)
  await seedTilesFirst(page, exercise, tileItems(key))
  await open(page, roundHash(exercise))
  const c = controls(page)
  const question = page.locator('.question')
  for (let step = 0; step <= 30; step++) {
    const state = await roundState(page)
    if (state === 'feedback') await c.feedback.click()
    else if (state === 'choice' || (state === 'tiles' && (await isChatStep(page)))) await answerAnything(page, state)
    else if (state === 'tiles') {
      const known = key.answers.get(await shownPromptId(page))
      if (known?.length === 1) return known[0].expected
      await question.locator('.bank button').first().click()
      await question.getByRole('button', { name: 'Controleer' }).click()
    } else throw new Error(`unexpected round state ${state}`)
  }
  throw new Error('no tiles step with a known sentence')
}

/** Presses on `source` and drags it to the point (x, y) in small moves, so the drag threshold is passed. */
async function dragToPoint(page: Page, source: Locator, x: number, y: number): Promise<void> {
  await source.scrollIntoViewIfNeeded()
  const from = await source.boundingBox()
  if (from === null) throw new Error('drag source is not visible')
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(x, y, { steps: 12 })
  await page.mouse.up()
}

async function boxOf(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox()
  if (box === null) throw new Error('element is not visible')
  return box
}

test('a tiles step places, moves and takes back words by drag and drop, and a tap still appends', async ({ page }) => {
  const expected = await openKnownTilesStep(page)
  const question = page.locator('.question')
  const bank = question.getByRole('list', { name: 'Woorden' })
  const line = question.getByRole('list', { name: 'Jouw zin' })
  const placed = line.getByRole('button')
  const fromBank = (word: string): Locator => bank.getByRole('button', { name: word, exact: true }).first()
  const words = tokenise(expected)
  if (words.length < 3) throw new Error(`the sentence ${expected} has fewer than three words`)
  const [first, second, third] = words
  const texts = async (): Promise<string[]> => (await placed.allInnerTexts()).map((text) => text.trim())

  // A tap appends: the first and the third word.
  await fromBank(first).click()
  await fromBank(third).click()
  await expect.poll(texts).toEqual([first, third])

  // The second word dragged from the bank into the gap between them.
  const left = await boxOf(placed.nth(0))
  const right = await boxOf(placed.nth(1))
  const sameLine = Math.abs(left.y - right.y) < left.height / 2
  const gapX = sameLine ? (left.x + left.width + right.x) / 2 : right.x + 2
  await dragToPoint(page, fromBank(second), gapX, right.y + right.height / 2)
  await expect.poll(texts).toEqual([first, second, third])

  // The last placed word dragged to the front.
  const front = await boxOf(placed.nth(0))
  await dragToPoint(page, placed.nth(2), front.x + 2, front.y + front.height / 2)
  await expect.poll(texts).toEqual([third, first, second])

  // The front word dragged out of the row, onto the bank, lies in the bank again.
  const bankBox = await boxOf(bank)
  await dragToPoint(page, placed.nth(0), bankBox.x + bankBox.width / 2, bankBox.y + bankBox.height - 4)
  await expect.poll(texts).toEqual([first, second])
  await expect(fromBank(third)).toBeVisible()
  await expect(question.locator('.tiles [aria-live="polite"]')).toContainText(joinTiles([first, second]))

  // A tap after the drags still appends.
  await fromBank(third).click()
  await expect.poll(texts).toEqual([first, second, third])
})

test('a tiles step builds the sentence from word tiles, with a tile taken back, and checks it', async ({ page }) => {
  const expected = await openKnownTilesStep(page)
  const question = page.locator('.question')

  const bank = question.getByRole('list', { name: 'Woorden' })
  const line = question.getByRole('list', { name: 'Jouw zin' })
  const submit = question.getByRole('button', { name: 'Controleer' })
  await expect(submit).toBeDisabled()
  const words = tokenise(expected)
  // A wrong tile, placed and taken back again.
  const wrong = (await bank.getByRole('button').allInnerTexts()).map((text) => text.trim()).find((text) => !words.includes(text))
  if (wrong === undefined) throw new Error('no wrong tile shown')
  await bank.getByRole('button', { name: wrong, exact: true }).first().click()
  await expect(line.getByRole('button')).toHaveCount(1)
  await line.getByRole('button').first().click()
  await expect(line.getByRole('button')).toHaveCount(0)

  for (const word of words) await bank.getByRole('button', { name: word, exact: true }).first().click()
  await expect(line.getByRole('button')).toHaveCount(words.length)
  await submit.click()
  await expect(page.locator('.feedback.goed')).toBeVisible()
  await expect(page.locator('.xp')).toContainText('+')
})

/** The chat question whose answers have no slots, so the test knows them; the round asks it first (due). */
const CHAT_EXERCISE = 'spreken-droomvakantie'
const CHAT_QUESTION = 'vakantie-wie-vraag'

/** Answers every step with anything until the chat step asking `question` shows as `state`; throws when none comes. */
async function playUntilChat(page: Page, state: 'choice' | 'tiles', question: string): Promise<void> {
  const c = controls(page)
  for (let step = 0; step < 30; step++) {
    const shown = await roundState(page)
    if (shown === state && (await isChatStep(page)) && (await page.locator('.question .chat').innerText()).includes(question)) return
    if (shown === 'feedback') await c.feedback.click()
    else if (shown === 'type') {
      await c.type.fill('x')
      await c.type.press('Enter')
    } else if (shown === 'choice' || shown === 'tiles') await answerAnything(page, shown)
    else throw new Error(`unexpected round state ${shown}`)
  }
  throw new Error(`no chat step as ${state}`)
}

/** Checks the thread of an answered chat step: Coco's question, the student's answer and Coco's reaction. */
async function expectChatAnswered(page: Page, question: string, answer: string): Promise<void> {
  const thread = page.getByRole('list', { name: 'Gesprek met Coco' })
  await expect(thread.getByRole('listitem')).toHaveCount(3)
  await expect(thread.getByRole('listitem').nth(0)).toContainText(`Coco: ${question}`)
  await expect(thread.getByRole('listitem').nth(1)).toContainText(`Jij: ${answer}`)
  const reaction = (await thread.getByRole('listitem').nth(2).locator('.said').innerText()).trim()
  expect([...PHRASES.correct, ...PHRASES.combo]).toContain(reaction)
  await expect(page.locator('.feedback.goed')).toBeVisible()
}

test('a chat step asks Coco\'s question, shows its meaning, and takes a chosen answer', async ({ page }) => {
  const { question, answers } = await replyAnswers(PROEFWERK.id, CHAT_QUESTION)
  // With "Alleen typen" a question that cannot be typed is chosen, never built.
  await seedOnlyTyping(page, [`phrase-reply:${CHAT_QUESTION}`])
  await open(page, roundHash(CHAT_EXERCISE))
  const asked = question.replace(' ?', '\u00a0?')
  await playUntilChat(page, 'choice', asked)
  const thread = page.getByRole('list', { name: 'Gesprek met Coco' })
  await expect(thread.getByRole('listitem')).toHaveCount(1)
  await expect(thread).toContainText(asked)

  const meaning = thread.getByRole('button', { name: 'Wat betekent dit?' })
  await expect(meaning).toHaveAttribute('aria-expanded', 'false')
  await meaning.click()
  await expect(meaning).toHaveAttribute('aria-expanded', 'true')
  await expect(thread).toContainText('Met wie')

  const options = page.locator('.question .options button.option')
  const texts = (await options.locator('.text').allInnerTexts()).map((text) => text.trim())
  const right = texts.find((text) => answers.includes(text))
  if (right === undefined) throw new Error(`no answer of the question among ${texts.join(', ')}`)
  await options.nth(texts.indexOf(right)).click()
  await page.locator('.question').getByRole('button', { name: 'Controleer' }).click()
  await expectChatAnswered(page, asked, right)
  // Coco reacts in the chat, not a second time under the question.
  await expect(page.locator('.mascot-row')).toHaveCount(0)
})

test('a chat step in a higher box is answered by building a fitting answer from tiles', async ({ page }) => {
  const { question, answers } = await replyAnswers(PROEFWERK.id, CHAT_QUESTION)
  // The question is due in box 4, so it is built from tiles; every other item is known well (box 5) and typed, so
  // the round has no match step.
  const known = { box: 5, due: '2026-10-30', last: YESTERDAY, seen: 6, wrong: 0 }
  const items = Object.fromEntries((await keyOf(CHAT_EXERCISE)).items.map((item) => [item.key, known]))
  items[`phrase-reply:${CHAT_QUESTION}`] = { box: 4, due: TODAY, last: YESTERDAY, seen: 4, wrong: 0 }
  await seedStorage(page, { [PROGRESS_KEY]: stored({ xp: 0, items, rules: {}, exercises: {} }) })
  await open(page, roundHash(CHAT_EXERCISE))
  const asked = question.replace(' ?', '\u00a0?')
  await playUntilChat(page, 'tiles', asked)
  const question$ = page.locator('.question')
  const bank = question$.getByRole('list', { name: 'Woorden' })
  const shown = (await bank.getByRole('button').allInnerTexts()).map((text) => text.trim())
  // Any answer of the question that the tiles hold is right; the drawn one always is among them.
  const answer = answers.find((text) => tokenise(text).every((word) => shown.includes(word)))
  if (answer === undefined) throw new Error(`no answer of the question in the tiles ${shown.join(', ')}`)
  const words = tokenise(answer)
  for (const word of words) await bank.getByRole('button', { name: word, exact: true }).first().click()
  await expect(question$.getByRole('list', { name: 'Jouw zin' }).getByRole('button')).toHaveCount(words.length)
  await question$.getByRole('button', { name: 'Controleer' }).click()
  await expectChatAnswered(page, asked, answer.replace(',', '').replace(/\.$/, ''))
  await expect(page.locator('.xp')).toContainText('+')
})

test('"Alleen typen" stays on after a reload', async ({ page }) => {
  await open(page, homeHash)
  const toggle = page.getByRole('switch', { name: /Alleen typen/ })
  await expect(toggle).not.toBeChecked()
  await toggle.click()
  await expect(toggle).toBeChecked()

  await page.reload()
  await expect(toggle).toBeChecked()
  const settings = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), GLOBAL_KEY)
  expect(settings).toMatchObject({ data: { settings: { onlyTyping: true } } })
})

test('the mute button is on every screen and stays muted after a reload', async ({ page }) => {
  await open(page)
  const mute = page.getByRole('button', { name: 'Geluid uit' })
  await expect(mute).toHaveAttribute('aria-pressed', 'false')
  await mute.click()
  await expect(mute).toHaveAttribute('aria-pressed', 'true')

  await open(page, roundHash('theorie'))
  await expect(mute).toHaveAttribute('aria-pressed', 'true')
  await page.reload()
  await expect(mute).toHaveAttribute('aria-pressed', 'true')
  const settings = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), GLOBAL_KEY)
  expect(settings).toMatchObject({ data: { settings: { muted: true } } })
})

/** Drags `source` onto `target` with the primary pointer, in small moves as a hand does. */
async function dragTo(page: Page, source: Locator, target: Locator): Promise<void> {
  const from = await source.boundingBox()
  const to = await target.boundingBox()
  if (from === null || to === null) throw new Error('drag source or target is not visible')
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 })
  await page.mouse.up()
}

async function xpOf(xp: Locator): Promise<number> {
  const match = /(\d+)\s*XP/.exec(await xp.innerText())
  if (match === null) throw new Error('no XP figure shown')
  return Number(match[1])
}

/** Width of the filled part of the overall progress bar, in pixels. */
async function fillWidth(page: Page): Promise<number> {
  const box = await page.locator('.overall-button .progress .fill').boundingBox()
  return box?.width ?? 0
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** A global document of version 10 with `totalXp` to spend in the shop, and nothing seen in the wardrobe yet. */
function shopper(totalXp: number, extra: Record<string, unknown> = {}): string {
  return stored(
    {
      totalXp,
      bestXp: totalXp,
      settings: { muted: true, autoSpeak: false, onlyTyping: false },
      daily: null,
      streak: { current: 0, best: 0, last: null },
      badges: { earned: {}, run: { current: 0, best: 0 }, corrected: 0, rounds: 0, perfectRounds: 0, roundEnds: [] },
      quest: null,
      coco: { head: null, eyes: null, neck: null, colour: 'klassiek', dance: 'dansje', background: null, title: null },
      bought: [],
      seenUnlocks: [],
      ...extra,
    },
    10,
  )
}

test('a newly earned item has a golden dot until it is tapped, also after a reload', async ({ page }) => {
  await seedStorage(page, { [GLOBAL_KEY]: shopper(60, { seenUnlocks: [] }) })
  await open(page, homeHash)
  await page.getByRole('button', { name: 'Aankleden' }).click()
  const wardrobe = page.getByRole('region', { name: 'Coco aankleden' })
  const scarf = wardrobe.locator('[data-item="sjaal"]')
  await expect(scarf).toHaveAccessibleName(/^Sjaal\W+nieuw$/)
  await expect(scarf.locator('.new-dot')).toBeVisible()
  // A free item is never new.
  await expect(wardrobe.locator('[data-item="klassiek"] .new-dot')).toHaveCount(0)
  await scarf.click()
  await expect(scarf).toHaveAttribute('aria-pressed', 'true')
  await expect(scarf.locator('.new-dot')).toHaveCount(0)
  await expect(scarf).toHaveAccessibleName('Sjaal')
  const global = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), GLOBAL_KEY)
  expect(global.data).toMatchObject({ seenUnlocks: ['sjaal'], coco: { neck: 'sjaal' } })

  await scarf.click()
  await expect(scarf).toHaveAttribute('aria-pressed', 'false')
  await expect(scarf.locator('.new-dot')).toHaveCount(0)
  await page.reload()
  await page.getByRole('button', { name: 'Aankleden' }).click()
  await expect(scarf).toHaveAttribute('aria-pressed', 'false')
  await expect(scarf.locator('.new-dot')).toHaveCount(0)
  await expect(scarf).toHaveAccessibleName('Sjaal')
})

test('the shop: try an item on, put it back, buy it, and it is worn', async ({ page }) => {
  const coco = { head: 'kepie', eyes: null, neck: null, colour: 'klassiek', dance: 'dansje', background: null, title: null }
  await seedStorage(page, { [GLOBAL_KEY]: shopper(2000, { bought: ['kepie'], coco }) })
  await open(page, homeHash)
  await page.getByRole('button', { name: 'Aankleden' }).click()
  const wardrobe = page.getByRole('region', { name: 'Coco aankleden' })
  const kepie = wardrobe.getByRole('button', { name: 'Kepie', exact: true })
  await expect(kepie).toHaveAttribute('aria-pressed', 'true')
  const bonnet = wardrobe.getByRole('button', { name: /^Bonnet\W+te koop voor 1600 XP$/ })
  await bonnet.click()
  // Trying the bonnet on replaces the kepie Coco wears.
  await expect(bonnet).toHaveAttribute('aria-pressed', 'true')
  await expect(kepie).toHaveAttribute('aria-pressed', 'false')
  const bar = page.getByRole('group', { name: 'Passen: Bonnet' })
  await expect(bar).toContainText('Bonnet voor 1600 XP?')
  await expect(bar.getByRole('button', { name: 'Kopen' })).toBeFocused()
  await bar.getByRole('button', { name: 'Terug' }).click()
  await expect(bar).toBeHidden()
  await expect(bonnet).toBeFocused()
  await expect(kepie).toHaveAttribute('aria-pressed', 'true')

  await bonnet.click()
  await bar.getByRole('button', { name: 'Kopen' }).click()
  await expect(bar).toBeHidden()
  const bought = wardrobe.getByRole('button', { name: 'Bonnet', exact: true })
  await expect(bought).toHaveAttribute('aria-pressed', 'true')
  await expect(bought).toBeFocused()
  const global = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), GLOBAL_KEY)
  expect(global.data).toMatchObject({ totalXp: 400, bestXp: 2000, bought: ['kepie', 'bonnet'], coco: { head: 'bonnet' } })
})

test('the shop: an item the total XP cannot pay yet says how much is missing', async ({ page }) => {
  await seedStorage(page, { [GLOBAL_KEY]: shopper(1000) })
  await open(page, homeHash)
  await page.getByRole('button', { name: 'Aankleden' }).click()
  await page.getByRole('button', { name: /^Kepie\W+te koop voor 3000 XP$/ }).click()
  const bar = page.getByRole('group', { name: 'Passen: Kepie' })
  await expect(bar).toContainText('Nog 2000 XP sparen!')
  await expect(bar.getByRole('button', { name: 'Kopen' })).toHaveCount(0)
})

test('the shop: a bought title stands above what Coco says', async ({ page }) => {
  await seedStorage(page, { [GLOBAL_KEY]: shopper(100, { bought: ['petit-genie'] }) })
  await open(page, homeHash)
  await expect(page.getByText('Coco, le Petit Génie')).toHaveCount(0)
  await page.getByRole('button', { name: 'Aankleden' }).click()
  await page.getByRole('region', { name: 'Coco aankleden' }).getByRole('button', { name: 'le Petit Génie het kleine genie' }).click()
  await expect(page.getByText('Coco, le Petit Génie')).toBeVisible()
})
