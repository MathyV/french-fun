// Validates everything under /content. Prints every problem to stderr and exits non-zero if there is one.
// Run with `npm run validate-content` (plain Node, which strips the TypeScript types).
import { readFile, readdir } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ContentError, formatIssue } from '../src/core/content/issues.ts'
import { validateContentTree } from '../src/core/content/validate.ts'

const contentRoot = fileURLToPath(new URL('../content/', import.meta.url))

async function readContentTree(root: string): Promise<Map<string, string>> {
  let entries
  try {
    entries = await readdir(root, { recursive: true, withFileTypes: true })
  } catch (error) {
    throw new Error(`cannot read the content directory ${root}`, { cause: error })
  }
  const files = new Map<string, string>()
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath, entry.name)
    files.set(relative(root, path).split(sep).join('/'), await readFile(path, 'utf8'))
  }
  return files
}

const files = await readContentTree(contentRoot)
try {
  const { proefwerken } = validateContentTree(files)
  console.log(`Content is valid: ${files.size} files, ${proefwerken.length} proefwerken.`)
} catch (error) {
  if (!(error instanceof ContentError)) throw error
  for (const issue of error.issues) console.error(`content/${formatIssue(issue)}`)
  console.error(`\n${error.issues.length} content ${error.issues.length === 1 ? 'problem' : 'problems'} found.`)
  process.exitCode = 1
}
