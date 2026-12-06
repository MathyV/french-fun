// defineGenerator: turns a generator module into a registry entry. Node-runnable (see src/core/content/schema.ts).
// Generator modules import it from here, so the registry can import them without an import cycle.
import * as v from 'valibot'
import type { GeneratorModule, RegisteredGenerator } from './types.ts'

/** Registers a generator module. The returned value keeps the config type inside a closure. */
export function defineGenerator<C>(module: GeneratorModule<C>): RegisteredGenerator {
  return {
    name: module.name,
    interactions: module.interactions,
    bind(content, exercise) {
      const parsed = v.safeParse(module.configSchema, exercise.config)
      if (!parsed.success) {
        return {
          ok: false,
          issues: parsed.issues.map((issue) => ({
            path: ['config', ...(issue.path?.map((item) => pathKey(item.key)) ?? [])],
            message: issue.message,
          })),
        }
      }
      const config = parsed.output
      return {
        ok: true,
        generator: {
          seeds: () => module.seeds(content, exercise, config),
          build: (key, rng, options) => {
            const item = module.build(content, exercise, config, key, rng, options)
            const rule = options?.rule
            if (rule !== undefined && !item.rules.includes(rule)) {
              throw new Error(`generator "${module.name}" built item "${key}" without rule "${rule}"`)
            }
            return item
          },
          check: () => module.check?.(content, config) ?? [],
          diagnosableRules: () => module.diagnosableRules?.(content, exercise, config) ?? [],
        },
      }
    },
  }
}

function pathKey(key: unknown): string | number {
  return typeof key === 'number' ? key : String(key)
}
