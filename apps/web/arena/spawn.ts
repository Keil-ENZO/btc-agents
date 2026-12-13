import { spawn } from "node:child_process"
import { mkdirSync, openSync } from "node:fs"
import path from "node:path"

/**
 * Starts a detached worker driving `runId`, logging to logs/<runId>.log.
 * It outlives the request and the dev server's reloads.
 */
export function spawnWorker(runId: string): void {
  const cwd = process.cwd()
  mkdirSync(path.join(cwd, "logs"), { recursive: true })
  const log = openSync(path.join(cwd, "logs", `${runId}.log`), "a")
  const child = spawn(
    process.execPath,
    ["--env-file=.env", "--import", "tsx", "arena/run.ts", "--run", runId],
    { cwd, detached: true, stdio: ["ignore", log, log] }
  )
  child.unref()
}
