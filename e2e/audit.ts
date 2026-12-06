// Checks of the layout and accessibility every screen must pass, called on each screen the tests visit: no
// horizontal overflow, touch targets and input text large enough, named controls and images, and a heading outline.
import type { Page } from '@playwright/test'
import { expect } from './fixtures.ts'

/** Smallest width and height of a touch target, in CSS pixels. */
const MIN_TARGET = 44
/** Smallest font size of a text field, in CSS pixels: below it, phones zoom in on focus. */
const MIN_INPUT_FONT = 16

/** Roles of the controls a student operates, which need an accessible name. */
const NAMED_ROLES = ['button', 'link', 'textbox', 'switch', 'checkbox', 'radio', 'combobox', 'slider', 'spinbutton', 'img']

interface LayoutReport {
  scrollWidth: number
  innerWidth: number
  visualWidth: number
  /** Elements that reach past the right edge of the viewport. */
  overflowing: string[]
  /** Visible targets smaller than MIN_TARGET in either direction. */
  smallTargets: string[]
  /** Text fields with a font size below MIN_INPUT_FONT. */
  smallInputs: string[]
}

/** Asserts the checks of this module on the screen `page` shows now. */
export async function auditScreen(page: Page): Promise<void> {
  const viewport = page.viewportSize()
  if (viewport === null) throw new Error('the page has no fixed viewport')
  const report = await page.evaluate(
    ({ minTarget, minInputFont, width }): LayoutReport => {
      const describe = (element: Element): string => {
        const text = (element.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
        const classes = typeof element.className === 'string' && element.className !== '' ? `.${element.className.trim().split(/\s+/).join('.')}` : ''
        return `${element.tagName.toLowerCase()}${classes} "${text}"`
      }
      const visible = (element: Element): boolean => {
        const box = element.getBoundingClientRect()
        if (box.width === 0 || box.height === 0) return false
        return element.checkVisibility({ visibilityProperty: true, opacityProperty: false })
      }
      const shown = [...document.body.querySelectorAll('*')].filter(visible)
      const wide = shown
        .filter((element) => element.getBoundingClientRect().right > width + 0.5)
        // The outermost element that reaches past the edge is the one to fix; its descendants follow from it.
        .filter((element, _, all) => !all.some((other) => other !== element && other.contains(element)))
      // Text that runs out of its box: it overlaps what is next to it, and at the edge it widens the page.
      // The box an element's text lays out in, null when that text is clipped (visually hidden text, for one).
      const box = (element: Element): Element | null => {
        let current: Element = element
        for (;;) {
          const style = getComputedStyle(current)
          if (style.overflowX !== 'visible' || style.clipPath !== 'none') return null
          if (style.display !== 'inline' || current.parentElement === null) return current
          current = current.parentElement
        }
      }
      const spilling = shown.filter((element) => {
        const container = box(element)
        if (container === null) return false
        const edge = container.getBoundingClientRect()
        return [...element.childNodes].some((node) => {
          if (node.nodeType !== Node.TEXT_NODE || (node.textContent ?? '').trim() === '') return false
          const range = document.createRange()
          range.selectNodeContents(node)
          const text = range.getBoundingClientRect()
          return text.right > edge.right + 1 || text.left < edge.left - 1
        })
      })
      const overflowing = [...new Set([...wide, ...spilling])].map(describe)
      const targets = document.body.querySelectorAll('button, a[href], input, select, textarea, [role="button"], [role="switch"], summary')
      const smallTargets = [...targets]
        .filter(visible)
        // A link inside running text is exempt (WCAG 2.5.8): its size follows the text.
        .filter((element) => !(element.tagName === 'A' && getComputedStyle(element).display === 'inline' && element.parentElement?.closest('p') != null))
        .filter((element) => {
          // A visually small native control sits in a label that is the target.
          const target = element.tagName === 'INPUT' && element.closest('label') !== null ? element.closest('label')! : element
          const box = target.getBoundingClientRect()
          return box.width < minTarget - 0.5 || box.height < minTarget - 0.5
        })
        .map((element) => {
          const box = element.getBoundingClientRect()
          return `${describe(element)} ${Math.round(box.width)}x${Math.round(box.height)}`
        })
      const smallInputs = [...document.body.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]), select, textarea')]
        .filter((element) => parseFloat(getComputedStyle(element).fontSize) < minInputFont)
        .map(describe)
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        visualWidth: window.visualViewport?.width ?? window.innerWidth,
        overflowing,
        smallTargets,
        smallInputs,
      }
    },
    { minTarget: MIN_TARGET, minInputFont: MIN_INPUT_FONT, width: viewport.width },
  )

  expect(report.overflowing, 'elements wider than the viewport, and text wider than its box').toEqual([])
  expect(report.scrollWidth, 'page width').toBeLessThanOrEqual(viewport.width)
  // With a mobile viewport, content wider than the screen widens the layout viewport and zooms the page out.
  expect(report.innerWidth, 'layout viewport width').toBe(viewport.width)
  expect(report.visualWidth, 'visual viewport width').toBe(viewport.width)
  expect(report.smallTargets, 'touch targets smaller than 44px').toEqual([])
  expect(report.smallInputs, 'text fields below 16px').toEqual([])

  const tree = await page.locator('body').ariaSnapshot()
  const lines = tree.split('\n')
  const unnamed = lines.filter((line) => new RegExp(`^\\s*- (${NAMED_ROLES.join('|')})( \\[[^\\]]*\\])?:?$`).test(line))
  expect(unnamed, 'controls and images without an accessible name').toEqual([])

  const levels = lines.flatMap((line) => {
    const match = /^\s*- '?heading .*\[level=(\d)\]/.exec(line)
    return match === null ? [] : [Number(match[1])]
  })
  expect(levels.filter((level) => level === 1), 'h1 headings').toHaveLength(1)
  expect(levels[0], 'the first heading').toBe(1)
  const skips = levels.filter((level, index) => index > 0 && level > levels[index - 1] + 1)
  expect(skips, `heading levels that skip one, in ${levels.join(',')}`).toEqual([])
}
