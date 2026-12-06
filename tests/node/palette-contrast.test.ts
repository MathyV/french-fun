// The colour pairs of the palette in src/app.css meet WCAG 2.2 AA: 4.5:1 for text, 3:1 for the edges of controls and
// the focus ring (non-text contrast, 1.4.11).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('../../src/app.css', import.meta.url), 'utf8')
const palette = new Map([...css.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6});/g)].map((match) => [match[1], match[2]]))

/** Relative luminance of a #rrggbb colour (WCAG 2.2, "relative luminance"). */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
  const [r, g, b] = channels.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

function colour(name: string): string {
  const value = palette.get(name)
  if (value === undefined) throw new Error(`no --color-${name} in src/app.css`)
  return value
}

/** Foreground and background variables used together, by the ratio they need. */
const TEXT_PAIRS: readonly (readonly [string, string])[] = [
  ['text', 'bg'],
  ['text', 'surface'],
  ['text', 'accent-bg'],
  ['text', 'success-bg'],
  ['text', 'danger-bg'],
  ['muted', 'bg'],
  ['muted', 'surface'],
  ['muted', 'accent-bg'],
  ['muted', 'success-bg'],
  ['muted', 'danger-bg'],
  ['primary', 'bg'],
  ['primary', 'surface'],
  ['on-primary', 'primary'],
  ['on-primary', 'primary-hover'],
  ['accent-text', 'accent-bg'],
  ['danger-text', 'danger-bg'],
  ['danger-text', 'surface'],
  ['success-text', 'success-bg'],
  ['success-text', 'surface'],
]

const NON_TEXT_PAIRS: readonly (readonly [string, string])[] = [
  ['control-border', 'surface'],
  ['control-border', 'bg'],
  // The focus ring (:focus-visible) is drawn in the primary colour.
  ['primary', 'bg'],
  ['primary', 'surface'],
]

describe('palette contrast', () => {
  it('computes the WCAG ratio', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
  })

  it.each(TEXT_PAIRS)('text in --color-%s on --color-%s reaches 4.5:1', (fg, bg) => {
    expect(contrast(colour(fg), colour(bg))).toBeGreaterThanOrEqual(4.5)
  })

  it.each(NON_TEXT_PAIRS)('--color-%s against --color-%s reaches 3:1', (fg, bg) => {
    expect(contrast(colour(fg), colour(bg))).toBeGreaterThanOrEqual(3)
  })
})
