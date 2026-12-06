// Pure helpers for choice and true/false buttons: keyboard shortcuts, layout and the state of each option.

/** The parts of a keyboard event the shortcuts look at. */
export interface KeyPress {
  key: string
  ctrlKey?: boolean
  metaKey?: boolean
  altKey?: boolean
}

/** What a key press does in a choice: select an option, or submit the selected one. */
export type ChoiceKeyAction = { kind: 'select'; index: number } | { kind: 'submit' }

/**
 * The action of a key press: keys 1 to 4 select the first to fourth option, Enter submits when an option is selected.
 * Returns null for any other key, a digit beyond the options or of an option a tip struck out (`removed`), Enter
 * without a selection, or a press with Ctrl, Cmd or Alt, which belongs to the browser.
 */
export function choiceKeyAction(
  press: KeyPress,
  optionCount: number,
  selected: number | undefined,
  removed: readonly number[] = [],
): ChoiceKeyAction | null {
  if (press.ctrlKey === true || press.metaKey === true || press.altKey === true) return null
  if (press.key === 'Enter') return selected === undefined ? null : { kind: 'submit' }
  if (!/^[1-4]$/.test(press.key)) return null
  const index = Number(press.key) - 1
  return index < optionCount && !removed.includes(index) ? { kind: 'select', index } : null
}

/**
 * The option an arrow key moves the selection to within a radio group, wrapping around and skipping the options a
 * tip struck out (`removed`); null for other keys or when no option is left. With nothing selected, Down and Right
 * pick the first option and Up and Left the last.
 */
export function choiceArrowIndex(
  key: string,
  optionCount: number,
  current: number | undefined,
  removed: readonly number[] = [],
): number | null {
  const step = key === 'ArrowDown' || key === 'ArrowRight' ? 1 : key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 0
  if (step === 0 || optionCount === 0) return null
  let index = current === undefined ? (step === 1 ? -1 : optionCount) : current
  for (let tried = 0; tried < optionCount; tried++) {
    index = (index + step + optionCount) % optionCount
    if (!removed.includes(index)) return index
  }
  return null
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
 * How an option looks: `idle` before answering (`picked` for the option selected but not yet submitted), then `correct` for the right option, `wrong` for the chosen wrong
 * option and `other` for the rest.
 */
export type OptionState = 'idle' | 'picked' | 'correct' | 'wrong' | 'other'

export function optionState(
  index: number,
  selected: number | undefined,
  correctIndex: number | undefined,
  pending?: number,
): OptionState {
  if (selected === undefined && correctIndex === undefined) return index === pending ? 'picked' : 'idle'
  if (index === correctIndex) return 'correct'
  if (index === selected) return 'wrong'
  return 'other'
}

/** The index the radio group's tab stop sits on before answering: the pending option, else the first not struck out. */
export function choiceTabStop(optionCount: number, pending: number | undefined, removed: readonly number[] = []): number | undefined {
  if (pending !== undefined && !removed.includes(pending)) return pending
  for (let index = 0; index < optionCount; index++) if (!removed.includes(index)) return index
  return undefined
}
