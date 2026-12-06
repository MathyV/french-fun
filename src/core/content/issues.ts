// Validation problems found in content files. Stays Node-runnable (see schema.ts).

export interface ContentIssue {
  /** File path relative to the content root, e.g. `2026-2027/proefwerk-1/vocab.json`. */
  file: string
  /** JSON path inside the file, e.g. `$[3].gender`; `$` is the whole file. */
  path: string
  message: string
}

/** Thrown when any content file is invalid. Carries every issue found, never a partial result. */
export class ContentError extends Error {
  readonly issues: readonly ContentIssue[]

  constructor(issues: readonly ContentIssue[]) {
    super(`Invalid content (${issues.length} ${issues.length === 1 ? 'problem' : 'problems'}):\n${issues.map(formatIssue).join('\n')}`)
    this.name = 'ContentError'
    this.issues = issues
  }
}

export function formatIssue(issue: ContentIssue): string {
  return `${issue.file} ${issue.path}: ${issue.message}`
}

export type PathSegment = string | number

/** Builds a JSON path such as `$[3].slots.reason` or `$["odd key"]`. */
export function jsonPath(segments: readonly PathSegment[]): string {
  let path = '$'
  for (const segment of segments) {
    if (typeof segment === 'number') path += `[${segment}]`
    else if (/^[A-Za-z_$][\w$]*$/.test(segment)) path += `.${segment}`
    else path += `[${JSON.stringify(segment)}]`
  }
  return path
}

/** Collects issues for one file at a time. */
export class IssueCollector {
  readonly issues: ContentIssue[] = []

  add(file: string, segments: readonly PathSegment[], message: string): void {
    this.issues.push({ file, path: jsonPath(segments), message })
  }

  /** Throws a ContentError when any issue was collected. */
  throwIfAny(): void {
    if (this.issues.length > 0) throw new ContentError(this.issues)
  }
}
