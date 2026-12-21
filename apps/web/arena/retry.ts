import { BadRequestError } from "./market"

const FIRST_DELAY = 2_000
const MAX_DELAY = 60_000

/**
 * Calls `load` until it answers, waiting longer after each failure: the network
 * may be down for a while, at boot above all. `wait` returns false when the run
 * was stopped meanwhile, and the result is then null.
 */
export async function untilOnline<T>(
  load: () => Promise<T>,
  wait: (ms: number) => Promise<boolean>
): Promise<T | null> {
  for (let delay = FIRST_DELAY; ; delay = Math.min(delay * 2, MAX_DELAY)) {
    try {
      return await load()
    } catch (error) {
      if (error instanceof BadRequestError) throw error
      console.error(`market feed down, next try in ${delay / 1_000}s:`, error)
      if (!(await wait(delay))) return null
    }
  }
}
