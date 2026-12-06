// Pure helpers for choice and true/false buttons: keyboard shortcuts, layout and the state of each option.

/** The parts of a keyboard event the shortcuts look at. */
export interface KeyPress {
  key: string
  ctrlKey?: boolean
  metaKey?: boolean
  altKey?: boolean
}

/**
 * The option index a key press picks: keys 1 to 4 pick the first to fourth option. Returns null for any other key,
 * a digit beyond the options, or a press with Ctrl, Cmd or Alt, which belongs to the browser.
 */
export function choiceKeyIndex(press: KeyPress, optionCount: number): number | null {
  if (press.ctrlKey === true || press.metaKey === true || press.altKey === true) return null
  if (!/^[1-4]$/.test(press.key)) return null
  const index = Number(press.key) - 1
  return index < optionCount ? index : null
}

/** Whether a key press comes from a place where typing is meant, so a shortcut must not take it. */
export function isTypingTarget(tagName: string | undefined, isContentEditable: boolean): boolean {
  return isContentEditable || tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT'
}

/** Short options sit side by side (true/false); longer ones or more than two get a row each. */
export function choiceLayout(options: readonly { text: string }[]): 'row' | 'column' {
  return options.length === 2 && options.every((option) => option.text.length <= 14) ? 'row' : 'column'
}

/**
 * How an option looks: `idle` before answering, then `correct` for the right option, `wrong` for the chosen wrong
 * option and `other` for the rest.
 */
export type OptionState = 'idle' | 'correct' | 'wrong' | 'other'

export function optionState(index: number, selected: number | undefined, correctIndex: number | undefined): OptionState {
  if (selected === undefined && correctIndex === undefined) return 'idle'
  if (index === correctIndex) return 'correct'
  if (index === selected) return 'wrong'
  return 'other'
}
