// Screenshots of the main screens for review, at every viewport project, in e2e-screenshots/<project>/.
import { fileURLToPath } from 'node:url'
import type { Page, TestInfo } from '@playwright/test'
import { expect, open, test } from './fixtures.ts'
import { controls, homeHash, roundHash } from './round.ts'
import {
  accentedTypedItems,
  accentStep,
  answerWithoutAccents,
  choiceItems,
  keyOf,
  playCorrectly,
  playUntil,
  seedChoiceOnly,
  seedOnlyTyping,
} from './scenarios.ts'

const SCREENSHOTS = fileURLToPath(new URL('../e2e-screenshots/', import.meta.url))

async function shoot(page: Page, testInfo: TestInfo, name: string): Promise<void> {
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
