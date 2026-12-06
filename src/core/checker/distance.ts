// Edit distance for typo detection.

/**
 * Damerau-Levenshtein distance (unrestricted, Lowrance-Wagner): the fewest insertions, deletions, substitutions
 * and transpositions of two adjacent characters that turn `a` into `b`. Every operation costs 1, and a transposed
 * pair may still be edited further (`ca` to `abc` is 2). Works on code points.
 */
export function damerauLevenshtein(a: string, b: string): number {
  const s = Array.from(a)
  const t = Array.from(b)
  const max = s.length + t.length
  // d has a sentinel row and column (index 0) holding `max`; d[i + 1][j + 1] is the distance of s[..i) and t[..j).
  const d: number[][] = Array.from({ length: s.length + 2 }, () => new Array<number>(t.length + 2).fill(0))
  d[0][0] = max
  for (let i = 0; i <= s.length; i++) {
    d[i + 1][0] = max
    d[i + 1][1] = i
  }
  for (let j = 0; j <= t.length; j++) {
    d[0][j + 1] = max
    d[1][j + 1] = j
  }
  // Last row in which each character of s was seen.
  const lastRow = new Map<string, number>()
  for (let i = 1; i <= s.length; i++) {
    let lastMatchColumn = 0
    for (let j = 1; j <= t.length; j++) {
      const k = lastRow.get(t[j - 1]) ?? 0
      const l = lastMatchColumn
      let cost = 1
      if (s[i - 1] === t[j - 1]) {
        cost = 0
        lastMatchColumn = j
      }
      d[i + 1][j + 1] = Math.min(
        d[i][j] + cost,
        d[i + 1][j] + 1,
        d[i][j + 1] + 1,
        d[k][l] + (i - k - 1) + 1 + (j - l - 1),
      )
    }
    lastRow.set(s[i - 1], i)
  }
  return d[s.length + 1][t.length + 1]
}
