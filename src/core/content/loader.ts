// Loads content in the browser from `virtual:content` (plugins/content.ts), which holds every included file
// as a lazy chunk. Each load validates the files it returns and throws a ContentError instead of returning
// partial content.
import { files, indexText } from 'virtual:content'
import { parseIndex, parseProefwerk, proefwerkDir } from './validate.ts'
import type { ProefwerkContent, ProefwerkEntry } from './schema.ts'

/** An index entry as loaded by the app. */
export interface LoadedEntry extends ProefwerkEntry {
  /** The proefwerk is hidden (`visible: false`) and loadable only because the dev server includes it. */
  preview: boolean
}

export interface LoadedIndex {
  proefwerken: LoadedEntry[]
}

/** Content file paths relative to the content root. */
const filePaths = Object.keys(files)

async function readFile(path: string): Promise<string> {
  const load = files[path]
  if (load === undefined) throw new Error(`content file ${path} does not exist`)
  try {
    return await load()
  } catch (error) {
    throw new Error(`could not load content file ${path}`, { cause: error })
  }
}

/**
 * Loads and validates the index, including that every listed proefwerk folder exists. A production build
 * lists only visible proefwerken; the dev server also lists hidden ones, marked `preview`.
 */
export async function loadIndex(): Promise<LoadedIndex> {
  const index = parseIndex(indexText, filePaths)
  return { proefwerken: index.proefwerken.map((entry) => ({ ...entry, preview: !entry.visible })) }
}

/** Loads and validates every file of one proefwerk. */
export async function loadProefwerk(entry: ProefwerkEntry): Promise<ProefwerkContent> {
  const prefix = `${proefwerkDir(entry)}/`
  const names = filePaths.filter((path) => path.startsWith(prefix)).map((path) => path.slice(prefix.length))
  const texts = await Promise.all(names.map((name) => readFile(prefix + name)))
  return parseProefwerk(entry, new Map(names.map((name, i) => [name, texts[i]])))
}
