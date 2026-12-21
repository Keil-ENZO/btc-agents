import { and, asc, desc, eq, inArray } from "drizzle-orm"

import { db, pool } from "../db/client"
import {
  arenaAgents,
  arenaDecisions,
  arenaRuns,
  arenaTicks,
} from "../db/schema"
import { type Agent, type AgentSpec, buildAgent } from "./agents"
import { type Candle, closedOnly, fetchCandles, intervalMs } from "./market"
import { OLLAMA_URL } from "./params"
import { applyOrder, equity, type Portfolio } from "./portfolio"
import { untilOnline } from "./retry"

// Drives one run from wherever it stands. The run's status in the database is
// the control: `running` plays, `paused` waits, anything else ends the worker.
// Portfolios and the tick counter are read back, so a run resumes where it stopped.

const WINDOW = 60

type Run = typeof arenaRuns.$inferSelect
type LiveAgent = { id: string; agent: Agent; portfolio: Portfolio }

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function readControls(
  runId: string
): Promise<Pick<Run, "status" | "endsAt"> | null> {
  const [row] = await db
    .update(arenaRuns)
    .set({ heartbeatAt: new Date() })
    .where(eq(arenaRuns.id, runId))
    .returning({ status: arenaRuns.status, endsAt: arenaRuns.endsAt })
  return row ?? null
}

/**
 * Waits while paused. True when the run should keep playing. A run past its end
 * time is marked done, paused or not.
 */
async function shouldPlay(runId: string): Promise<boolean> {
  for (;;) {
    const run = await readControls(runId)
    if (run?.status !== "running" && run?.status !== "paused") return false
    if (run.endsAt && run.endsAt.getTime() <= Date.now()) {
      await db
        .update(arenaRuns)
        .set({ status: "done" })
        .where(
          and(
            eq(arenaRuns.id, runId),
            inArray(arenaRuns.status, ["running", "paused"])
          )
        )
      console.log("run done: end time reached")
      return false
    }
    if (run.status === "running") return true
    await sleep(1_000)
  }
}

/** Sleeps, checking the controls every second. False when the run was stopped. */
async function sleepUntil(runId: string, wakeAt: number): Promise<boolean> {
  while (Date.now() < wakeAt) {
    if (!(await shouldPlay(runId))) return false
    await sleep(1_000)
  }
  return true
}

async function playTick(
  run: Run,
  agents: LiveAgent[],
  window: Candle[],
  seq: number
) {
  const last = window[window.length - 1]!
  const price = last.close
  await db
    .insert(arenaTicks)
    .values({ runId: run.id, seq, at: new Date(last.closeTime), price })

  const summary: string[] = []
  for (const live of agents) {
    const started = Date.now()
    let decision: Awaited<ReturnType<Agent["decide"]>>
    let error: string | null = null
    try {
      decision = await live.agent.decide({
        candles: window,
        price,
        portfolio: live.portfolio,
        startingCash: run.startingCash,
        feeRate: run.feeRate,
        seq,
      })
    } catch (caught) {
      error =
        caught instanceof Error ? caught.message.slice(0, 500) : String(caught)
      decision = { action: "hold", fraction: 0, reason: "error, held" }
    }
    const latencyMs = Date.now() - started
    const before = live.portfolio
    live.portfolio = applyOrder(before, decision, price, run.feeRate)
    // An order that changed nothing (no BTC to sell, under the minimum size) is a hold.
    if (live.portfolio === before)
      decision = { ...decision, action: "hold", fraction: 0 }
    const value = equity(live.portfolio, price)

    await db.insert(arenaDecisions).values({
      runId: run.id,
      agentId: live.id,
      seq,
      action: decision.action,
      fraction: decision.fraction,
      price,
      cash: live.portfolio.cash,
      btc: live.portfolio.btc,
      equity: value,
      reason: decision.reason,
      latencyMs,
      error,
    })
    await db
      .update(arenaAgents)
      .set(live.portfolio)
      .where(eq(arenaAgents.id, live.id))
    summary.push(
      `${live.agent.name}: ${decision.action}${error ? "!" : ""} ${value.toFixed(0)}`
    )
  }
  console.log(`#${seq} ${price.toFixed(2)} | ${summary.join(" | ")}`)
}

/**
 * Drives the run while holding its advisory lock: a second worker started on
 * the same run (a double click, a resume while one is alive) exits at once.
 */
export async function driveRun(runId: string): Promise<void> {
  const lock = await pool.connect()
  try {
    const { rows } = await lock.query<{ locked: boolean }>(
      "select pg_try_advisory_lock(hashtext($1)) as locked",
      [runId]
    )
    if (!rows[0]?.locked) {
      console.log(`run ${runId}: another worker drives it, exiting`)
      return
    }
    await drive(runId)
  } finally {
    lock.release(true)
  }
}

async function drive(runId: string): Promise<void> {
  const [run] = await db.select().from(arenaRuns).where(eq(arenaRuns.id, runId))
  if (!run) throw new Error(`run ${runId} not found`)

  const rows = await db
    .select()
    .from(arenaAgents)
    .where(eq(arenaAgents.runId, runId))
    .orderBy(asc(arenaAgents.createdAt))
  const agents: LiveAgent[] = rows.map((row) => ({
    id: row.id,
    portfolio: { cash: row.cash, btc: row.btc },
    agent: buildAgent(
      (row.kind === "llm"
        ? {
            kind: "llm",
            name: row.name,
            model: row.model!,
            profile: row.profile as "naked" | "skilled",
          }
        : { kind: row.kind, name: row.name }) as AgentSpec,
      OLLAMA_URL,
      run.seed
    ),
  }))

  const [lastTick] = await db
    .select()
    .from(arenaTicks)
    .where(eq(arenaTicks.runId, runId))
    .orderBy(desc(arenaTicks.seq))
    .limit(1)
  let seq = lastTick ? lastTick.seq + 1 : 0
  const budget = run.ticks ?? Infinity
  console.log(
    `run ${run.id} (${run.mode}, ${agents.length} agents) from tick ${seq}`
  )

  const wait = (ms: number) => sleepUntil(run.id, Date.now() + ms)
  try {
    if (run.mode === "replay") {
      const end = run.replayEnd?.getTime() ?? Date.now()
      const fetched = await untilOnline(
        () => fetchCandles(run.symbol, run.interval, budget + WINDOW - 1, end),
        wait
      )
      if (!fetched) return
      const candles = closedOnly(fetched, end + 1)
      for (
        let i = WINDOW - 1 + seq;
        i < candles.length && seq < budget;
        i++, seq++
      ) {
        if (!(await shouldPlay(run.id))) return
        await playTick(run, agents, candles.slice(i - WINDOW + 1, i + 1), seq)
      }
    } else {
      const step = intervalMs(run.interval)
      let lastClose = lastTick?.at.getTime() ?? 0
      while (seq < budget) {
        if (!(await shouldPlay(run.id))) return
        const fetched = await untilOnline(
          () => fetchCandles(run.symbol, run.interval, WINDOW + 1),
          wait
        )
        if (!fetched) return
        const window = closedOnly(fetched).slice(-WINDOW)
        const last = window[window.length - 1]!
        if (last.closeTime > lastClose) {
          lastClose = last.closeTime
          await playTick(run, agents, window, seq++)
        }
        // Until just after the next candle closes.
        if (!(await sleepUntil(run.id, lastClose + step + 1_500))) return
      }
    }
    await db
      .update(arenaRuns)
      .set({ status: "done" })
      .where(eq(arenaRuns.id, run.id))
    console.log("run done")
  } catch (error) {
    await db
      .update(arenaRuns)
      .set({ status: "failed" })
      .where(eq(arenaRuns.id, run.id))
    throw error
  }
}
