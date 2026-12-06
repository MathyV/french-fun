// The sort interaction's data on an item: the bounds of a sort step and the checks of an item's card and groups.
// Node-runnable. See docs/EXERCISE-SYSTEM.md section 1 and docs/SESSION.md "Sort step".
import { normalise } from '../checker/index.ts'
import type { Item, ItemSort, SortGroup } from './types.ts'

/** A sort step needs at least this many cards. */
export const SORT_MIN_CARDS = 4

/** A sort step has at most this many cards, so all of them fit on a phone screen next to the groups. */
export const SORT_MAX_CARDS = 6

/** Groups an item's sort offers, at least and at most. */
export const SORT_MIN_GROUPS = 2
export const SORT_MAX_GROUPS = 4

/** Items whose sorts have equal keys have the same groups and can share a sort step. */
export function sortGroupsKey(sort: ItemSort): string {
  return JSON.stringify(sort.groups.map((group) => [group.id, group.label]))
}

/** The group with `id`; throws when the sort has none. */
export function sortGroup(sort: ItemSort, id: string): SortGroup {
  const group = sort.groups.find((candidate) => candidate.id === id)
  if (group === undefined) throw new Error(`no sort group "${id}"`)
  return group
}

/** The card as two cards of one step are told apart: two cards that differ only in letter case look alike. */
export function sortCardKey(item: Item): string {
  if (item.sort === undefined) throw new Error(`item "${item.key}" has no sort`)
  return normalise(item.sort.card).toLowerCase()
}

/**
 * What is wrong with an item's sort: an empty card, fewer than SORT_MIN_GROUPS or more than SORT_MAX_GROUPS groups,
 * a group id or label used twice, a group that is not one of the groups, or a `wrong` entry that is missing, empty,
 * or for no other group. Empty when it is sound.
 */
export function sortIssues(sort: ItemSort): string[] {
  const issues: string[] = []
  if (sort.card.trim() === '') issues.push('the sort card is empty')
  const { groups } = sort
  if (groups.length < SORT_MIN_GROUPS || groups.length > SORT_MAX_GROUPS) {
    issues.push(`the sort has ${groups.length} groups; it needs ${SORT_MIN_GROUPS} to ${SORT_MAX_GROUPS}`)
  }
  const ids = groups.map((group) => group.id)
  if (new Set(ids).size !== ids.length) issues.push('a sort group id occurs more than once')
  if (new Set(groups.map((group) => normalise(group.label))).size !== groups.length) issues.push('a sort group label occurs more than once')
  if (!ids.includes(sort.group)) issues.push(`the sort group "${sort.group}" is not one of ${ids.join(', ')}`)
  for (const id of ids) {
    if (id === sort.group) continue
    const rules = sort.wrong[id]
    if (rules === undefined || rules.length === 0) issues.push(`putting the card into "${id}" breaks no rule`)
  }
  for (const id of Object.keys(sort.wrong)) {
    if (id === sort.group || !ids.includes(id)) issues.push(`the sort names wrong rules for "${id}", which is no other group`)
  }
  return issues
}
