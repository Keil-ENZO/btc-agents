import { eq } from "drizzle-orm"
import { parseArgs } from "node:util"

import { db, pool } from "../db/client"
import { arenaRuns } from "../db/schema"
import { driveRun } from "./driver"
import { runParams } from "./params"
import { createRun, reopenRun } from "./setup"

// Run from apps/web:
//   pnpm arena --mode live                      new live run, until stopped
//   pnpm arena --mode live --hours 24           new live run, stops by itself after 24 h
//   pnpm arena --mode replay --ticks 120        new replay of the last 120 candles
//   pnpm arena --mode replay --interval 1h --ticks 300 --end 2026-11-20T00:00Z --seed 7
//                                               a fixed window with fixed dice
//   pnpm arena --run <id>                       resume an existing run
// Ctrl-C pauses the run: resume it from the page or with --run.

const { values: args } = parseArgs({
  options: {
    run: { type: "string" },
    mode: { type: "string", default: "replay" },
    ticks: { type: "string" },
    hours: { type: "string" },
    interval: { type: "string", default: "1m" },
    models: { type: "string", default: "nemotron-3.5-lightning" },
    cash: { type: "string", default: "10000" },
    fee: { type: "string", default: "0.001" },
    name: { type: "string" },
    end: { type: "string" },
    seed: { type: "string" },
  },
})

async function main() {
  let runId = args.run
  if (!runId) {
    const params = runParams.parse({
      name: args.name,
      mode: args.mode,
      interval: args.interval,
      ticks: args.ticks ?? (args.mode === "replay" ? 120 : undefined),
      hours: args.hours,
      models: args
        .models!.split(",")
        .map((m) => m.trim())
        .filter(Boolean),
      startingCash: args.cash,
      feeRate: args.fee,
      end: args.end,
      seed: args.seed,
    })
    runId = await createRun(params)
  } else {
    await reopenRun(runId)
  }

  const id = runId
  process.once("SIGINT", () => {
    console.log("\npaused: resume from the page or with --run")
    void db
      .update(arenaRuns)
      .set({ status: "paused" })
      .where(eq(arenaRuns.id, id))
      .finally(() => process.exit(0))
  })
  await driveRun(runId)
}

main()
  .catch((error: unknown) => {
    console.error("arena: failed", error)
    process.exitCode = 1
  })
  .finally(() => pool.end())
