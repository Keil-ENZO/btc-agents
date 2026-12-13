import { eq } from "drizzle-orm"

import { db, pool } from "../db/client"
import { arenaRuns } from "../db/schema"
import { spawnWorker } from "./spawn"

// Run at container start: the workers died with the previous container, so
// every run still marked running gets a new one.

async function main() {
  const runs = await db
    .select({ id: arenaRuns.id, name: arenaRuns.name })
    .from(arenaRuns)
    .where(eq(arenaRuns.status, "running"))
  for (const run of runs) {
    spawnWorker(run.id)
    console.log(`resume: worker started for ${run.name}`)
  }
}

main()
  .catch((error: unknown) => {
    console.error("resume: failed", error)
    process.exitCode = 1
  })
  .finally(() => pool.end())
