import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, resolveConfig } from 'vite'
import type { InlineConfig } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { contentPlugin, E2E_MODE, E2E_OUT_DIR, generateContentModule } from '../../plugins/content.ts'

const VITE_CONFIG = fileURLToPath(new URL('../../vite.config.ts', import.meta.url))
const LOADER = fileURLToPath(new URL('../../src/core/content/loader.ts', import.meta.url))

// Unique strings that occur only in the files of one proefwerk and in its index entry.
const VISIBLE_MARKER = 'zichtbaar-merkteken-7f3a'
const HIDDEN_MARKER = 'verborgen-merkteken-c91e'

let root: string

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'french-fun-content-'))
  const content = join(root, 'content')
  const index = {
    proefwerken: [
      { id: 'zichtbaar', title: `Zichtbaar ${VISIBLE_MARKER}`, schoolyear: '2026-2027', visible: true, current: true },
      { id: 'verborgen', title: `Verborgen ${HIDDEN_MARKER}`, schoolyear: '2026-2027', visible: false, current: false },
    ],
  }
  const meta = (marker: string): string =>
    JSON.stringify({ title: `Titel ${marker}`, topics: [{ id: 'onderwerp', label: `Ik kan ${marker}.` }] })
  await mkdir(join(content, '2026-2027', 'zichtbaar'), { recursive: true })
  await mkdir(join(content, '2026-2027', 'verborgen'), { recursive: true })
  await writeFile(join(content, 'index.json'), JSON.stringify(index))
  await writeFile(join(content, '2026-2027', 'zichtbaar', 'meta.json'), meta(VISIBLE_MARKER))
  await writeFile(join(content, '2026-2027', 'verborgen', 'meta.json'), meta(HIDDEN_MARKER))
  // The entry loads every listed proefwerk, so every included file must end up in the bundle.
  await writeFile(
    join(root, 'main.ts'),
    `import { loadIndex, loadProefwerk } from ${JSON.stringify(LOADER)}\n` +
      'const index = await loadIndex()\n' +
      'for (const entry of index.proefwerken) console.log(await loadProefwerk(entry))\n',
  )
})

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('virtual:content', () => {
  it('lists every registered proefwerk when serving', async () => {
    const code = await generateContentModule(join(root, 'content'), true)
    expect(code).toContain('2026-2027/zichtbaar/meta.json')
    expect(code).toContain('2026-2027/verborgen/meta.json')
    expect(code).toContain(HIDDEN_MARKER)
  })

  it('lists only visible proefwerken for a production build', async () => {
    const code = await generateContentModule(join(root, 'content'), false)
    expect(code).toContain('2026-2027/zichtbaar/meta.json')
    expect(code).not.toContain('verborgen')
  })

  it('rejects an invalid index, since the selection depends on it', async () => {
    const broken = await mkdtemp(join(tmpdir(), 'french-fun-content-'))
    try {
      await writeFile(join(broken, 'index.json'), JSON.stringify({ proefwerken: [{ id: 'x' }] }))
      await expect(generateContentModule(broken, false)).rejects.toThrow(/Invalid content/)
    } finally {
      await rm(broken, { recursive: true, force: true })
    }
  })

  it('keeps hidden proefwerken out of the production bundle', { timeout: 30_000 }, async () => {
    const text = await bundleText({ configFile: false, plugins: [contentPlugin()] })
    expect(text).toContain(VISIBLE_MARKER)
    expect(text).not.toContain(HIDDEN_MARKER)
    expect(text).not.toContain('verborgen')
  })

  it('keeps hidden proefwerken out of a build with the project config and its default mode', { timeout: 30_000 }, async () => {
    const config = await resolveConfig({ configFile: VITE_CONFIG, root }, 'build', 'production')
    expect(config.build.outDir).toBe('dist')
    const text = await bundleText({ configFile: VITE_CONFIG })
    expect(text).toContain(VISIBLE_MARKER)
    expect(text).not.toContain(HIDDEN_MARKER)
  })

  it('includes hidden proefwerken in the e2e build, written to dist-e2e', { timeout: 30_000 }, async () => {
    const config = await resolveConfig({ configFile: VITE_CONFIG, root, mode: E2E_MODE }, 'build')
    expect(config.build.outDir).toBe(E2E_OUT_DIR)
    const text = await bundleText({ configFile: VITE_CONFIG, mode: E2E_MODE })
    expect(text).toContain(VISIBLE_MARKER)
    expect(text).toContain(HIDDEN_MARKER)
  })

  it('refuses an e2e build that would write to dist', async () => {
    await expect(bundleText({ configFile: false, mode: E2E_MODE, plugins: [contentPlugin()] })).rejects.toThrow(/dist-e2e/)
  })
})

/** All code and assets of a build of the fixture's main.ts, without writing it. */
async function bundleText(config: InlineConfig): Promise<string> {
  const result = await build({
    ...config,
    root,
    logLevel: 'silent',
    build: { write: false, rolldownOptions: { input: join(root, 'main.ts') } },
  })
  const outputs = Array.isArray(result) ? result : [result]
  const files = outputs.flatMap((output) => {
    if (!('output' in output)) throw new Error('expected a bundle, not a watcher')
    return output.output
  })
  return files.map((file) => (file.type === 'chunk' ? file.code : String(file.source))).join('\n')
}
