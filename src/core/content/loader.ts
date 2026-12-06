// Loads content in the browser. Vite bundles every file under /content as a lazy chunk; each load
// validates the files it returns and throws a ContentError instead of returning partial content.
import { INDEX_FILE, parseIndex, parseProefwerk, proefwerkDir } from './validate.ts'
import type { ContentIndex, ProefwerkContent, ProefwerkEntry } from './schema.ts'

const ROOT = '/content/'

const contentFiles = import.meta.glob<string>('/content/**/*.json', { query: '?raw', import: 'default' })

/** Content file paths relative to the content root. */
const filePaths = Object.keys(contentFiles).map((key) => key.slice(ROOT.length))

async function readFile(path: string): Promise<string> {
  const load = contentFiles[ROOT + path]
  if (load === undefined) throw new Error(`content file ${path} does not exist`)
  try {
    return await load()
  } catch (error) {
    throw new Error(`could not load content file ${path}`, { cause: error })
  }
}

/** Loads and validates `content/index.json`, including that every registered proefwerk folder exists. */
export async function loadIndex(): Promise<ContentIndex> {
  return parseIndex(await readFile(INDEX_FILE), filePaths)
}

/** Loads and validates every file of one proefwerk. */
export async function loadProefwerk(entry: ProefwerkEntry): Promise<ProefwerkContent> {
  const prefix = `${proefwerkDir(entry)}/`
  const names = filePaths.filter((path) => path.startsWith(prefix)).map((path) => path.slice(prefix.length))
  const texts = await Promise.all(names.map((name) => readFile(prefix + name)))
  return parseProefwerk(entry, new Map(names.map((name, i) => [name, texts[i]])))
}
