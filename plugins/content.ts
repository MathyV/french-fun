// Vite plugin providing `virtual:content`: the content files the app may load, each as a lazy chunk.
// A production build includes only the proefwerken marked `visible` in content/index.json, so hidden
// proefwerken never reach dist/. The dev server (and Vitest) includes every registered proefwerk for preview, and
// so does a build in the end-to-end mode (`vite build --mode e2e`), which must write to dist-e2e/ instead.
import { readFile, readdir } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { normalizePath } from 'vite'
import type { Plugin } from 'vite'
import { INDEX_FILE, parseIndex, proefwerkDir } from '../src/core/content/validate.ts'

export const CONTENT_MODULE_ID = 'virtual:content'

/** Vite mode of the end-to-end build: it includes hidden proefwerken and writes to E2E_OUT_DIR. */
export const E2E_MODE = 'e2e'

/** Output directory of the end-to-end build, never the deployed dist/. */
export const E2E_OUT_DIR = 'dist-e2e'
const RESOLVED_ID = `\0${CONTENT_MODULE_ID}`

export interface ContentPluginOptions {
  /** Content root; defaults to `content/` under the Vite root. */
  contentDir?: string
}

export function contentPlugin(options: ContentPluginOptions = {}): Plugin {
  let contentDir = ''
  let includeHidden = false

  return {
    name: 'french-fun:content',

    configResolved(config) {
      contentDir = resolve(config.root, options.contentDir ?? 'content')
      includeHidden = config.command === 'serve' || config.mode === E2E_MODE
      // The deploy uploads dist/: a build with hidden proefwerken writes only to E2E_OUT_DIR.
      const outDir = resolve(config.root, config.build.outDir)
      if (config.command === 'build' && includeHidden && outDir !== resolve(config.root, E2E_OUT_DIR)) {
        throw new Error(`the ${E2E_MODE} build includes hidden proefwerken and must write to ${E2E_OUT_DIR}/, not ${outDir}`)
      }
    },

    resolveId: {
      filter: { id: new RegExp(`^${CONTENT_MODULE_ID}$`) },
      handler() {
        return RESOLVED_ID
      },
    },

    load: {
      filter: { id: new RegExp(`^\\0${CONTENT_MODULE_ID}$`) },
      handler() {
        return generateContentModule(contentDir, includeHidden)
      },
    },

    // The module lists files and inlines the index, so adding or removing a content file or editing the
    // index regenerates it. Edits to other files reach the app through their own `?raw` modules.
    hotUpdate({ type, file }) {
      const path = relative(contentDir, file)
      if (path === '' || path.startsWith('..') || isAbsolute(path) || (type === 'update' && path !== INDEX_FILE)) return
      const module = this.environment.moduleGraph.getModuleById(RESOLVED_ID)
      if (module === undefined) return
      this.environment.moduleGraph.invalidateModule(module)
      this.environment.hot.send({ type: 'full-reload' })
      return []
    },
  }
}

/**
 * Source of `virtual:content`. Exports `indexText`, the index restricted to the included proefwerken, and
 * `files`, which maps each included file path relative to the content root to a loader of its text.
 * Throws a ContentError when the index is invalid, because the selection depends on it.
 */
export async function generateContentModule(contentDir: string, includeHidden: boolean): Promise<string> {
  const paths = await listJsonFiles(contentDir)
  const index = parseIndex(await readFile(join(contentDir, INDEX_FILE), 'utf8'), paths)
  const included = index.proefwerken.filter((entry) => includeHidden || entry.visible)
  const prefixes = included.map((entry) => `${proefwerkDir(entry)}/`)
  const files = paths.filter((path) => prefixes.some((prefix) => path.startsWith(prefix)))

  const indexText = JSON.stringify({ ...index, proefwerken: included })
  const loaders = files.map((path) => {
    const specifier = `${normalizePath(join(contentDir, path))}?raw`
    return `  ${JSON.stringify(path)}: () => import(${JSON.stringify(specifier)}).then((m) => m.default),`
  })
  return `export const indexText = ${JSON.stringify(indexText)}\nexport const files = {\n${loaders.join('\n')}\n}\n`
}

/** JSON files under the content root, as `/`-separated paths relative to it. */
async function listJsonFiles(contentDir: string): Promise<string[]> {
  const entries = await readdir(contentDir, { recursive: true, withFileTypes: true })
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => relative(contentDir, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .sort()
}
