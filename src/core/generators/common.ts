// Config fields shared by several generators. Node-runnable (see src/core/content/schema.ts).
import * as v from 'valibot'

/** Number of items in one round. */
export const ItemsPerRoundSchema = v.optional(
  v.pipe(v.number(), v.integer('must be an integer'), v.minValue(4), v.maxValue(20)),
  10,
)

/**
 * Topic of a seed whose content has no topic, such as a question on a rule card without one. It is no topic id, so
 * such items appear only in a round over all topics, and the per-topic minimum of items does not apply to it.
 */
export const NO_TOPIC = ''
