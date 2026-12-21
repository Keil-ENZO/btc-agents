"use server"

import { and, eq, inArray } from "drizzle-orm"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { listModels, runParams } from "@/arena/params"
import { parisToDate } from "@/arena/paris-time"
import { createRun, reopenRun } from "@/arena/setup"
import { spawnWorker } from "@/arena/spawn"
import { db } from "@/db/client"
import { arenaRuns } from "@/db/schema"

// The page's controls. The worker reads the run status every second: these
// actions only write it, and start a worker when none is alive.

const id = z.uuid()

export type StartState = { error: string | null }

export async function startRun(
  _: StartState,
  form: FormData
): Promise<StartState> {
  const available = await listModels()
  const models = form.getAll("models").map(String)
  const unknown = models.filter((m) => !available.includes(m))
  if (unknown.length) return { error: `Unknown model: ${unknown.join(", ")}` }

  const ticks = String(form.get("ticks") ?? "").trim()
  const endText = String(form.get("end") ?? "").trim()
  const end = endText ? parisToDate(endText) : undefined
  if (end === null) return { error: "end: not a date" }
  const hours = String(form.get("hours") ?? "").trim()
  const seed = String(form.get("seed") ?? "").trim()
  const parsed = runParams.safeParse({
    name: String(form.get("name") ?? "") || undefined,
    mode: form.get("mode"),
    interval: form.get("interval"),
    ticks: ticks === "" ? undefined : ticks,
    hours: hours === "" ? undefined : hours,
    models,
    startingCash: form.get("startingCash"),
    feeRate: Number(form.get("feePct")) / 100,
    end: form.get("mode") === "replay" ? end : undefined,
    seed: seed === "" ? undefined : seed,
  })
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return { error: `${issue?.path.join(".") || "form"}: ${issue?.message}` }
  }

  let runId: string
  try {
    runId = await createRun(parsed.data)
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) }
  }
  spawnWorker(runId)
  redirect(`/?run=${runId}`)
}

async function setStatus(runId: string, status: "paused" | "done") {
  if (!id.safeParse(runId).success) return
  await db.update(arenaRuns).set({ status }).where(eq(arenaRuns.id, runId))
  revalidatePath("/")
}

export async function pauseRun(runId: string) {
  await setStatus(runId, "paused")
}

/**
 * Resumes a paused, stopped or failed run. Always starts a worker: when one is
 * still alive, the new one finds the run's lock taken and exits at once.
 */
export async function resumeRun(runId: string) {
  if (!id.safeParse(runId).success) return
  const run = await reopenRun(runId)
  revalidatePath("/")
  if (run) spawnWorker(runId)
}

export async function stopRun(runId: string) {
  await setStatus(runId, "done")
}

/** Deletes runs that no worker is driving. */
export async function deleteRun(runId: string) {
  if (!id.safeParse(runId).success) return
  await db
    .delete(arenaRuns)
    .where(
      and(
        eq(arenaRuns.id, runId),
        inArray(arenaRuns.status, ["done", "failed", "paused"])
      )
    )
  revalidatePath("/")
  redirect("/")
}
