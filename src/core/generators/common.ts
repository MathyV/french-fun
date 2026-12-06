// Config fields shared by several generators. Node-runnable (see src/core/content/schema.ts).
import * as v from 'valibot'

/** Number of items in one round. */
export const ItemsPerRoundSchema = v.optional(
  v.pipe(v.number(), v.integer('must be an integer'), v.minValue(4), v.maxValue(20)),
  10,
)
