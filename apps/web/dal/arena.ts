import { asc, desc, eq } from "drizzle-orm"
import { z } from "zod"

import { db } from "../db/client"
import {
  arenaAgents,
  arenaDecisions,
  arenaRuns,
  arenaTicks,
} from "../db/schema"

// What the arena screen shows.

export type RunSummary = {
  id: string
  name: string
  mode: "live" | "replay"
  status: "running" | "paused" | "done" | "failed"
  /** True when a worker answered in the last 30 seconds. */
  workerAlive: boolean
  createdAt: string
}

export type AgentRow = {
  id: string
  name: string
  kind: "random" | "hold" | "llm"
  profile: string | null
  equity: number
  pnlPct: number
  cash: number
  btc: number
  trades: number
  errors: number
  avgLatencyMs: number | null
  /** Equity at each tick seq, for the chart. */
  curve: { seq: number; equity: number }[]
}

export type DecisionRow = {
  id: string
  seq: number
  /** Market time of the tick the order filled at, ISO. */
  at: string
  agent: string
  action: "buy" | "sell" | "hold"
  fraction: number
  price: number
  equity: number
  reason: string | null
  error: string | null
  latencyMs: number | null
}

export type RunView = {
  run: RunSummary & {
    symbol: string
    interval: string
    startingCash: number
    feeRate: number
    ticks: number | null
    endsAt: string | null
    seed: number
    /** Replay only: close of the window's last candle, ISO. */
    replayEnd: string | null
  }
  price: { seq: number; at: string; price: number }[]
  agents: AgentRow[]
  /** Latest first. */
  decisions: DecisionRow[]
}

const runId = z.uuid()

function summarize(run: typeof arenaRuns.$inferSelect): RunSummary {
  return {
    id: run.id,
    name: run.name,
    mode: run.mode,
    status: run.status,
    workerAlive:
      run.heartbeatAt !== null &&
      Date.now() - run.heartbeatAt.getTime() < 30_000,
    createdAt: run.createdAt.toISOString(),
  }
}

export async function getRuns(): Promise<RunSummary[]> {
  const rows = await db
    .select()
    .from(arenaRuns)
    .orderBy(desc(arenaRuns.createdAt))
    .limit(30)
  return rows.map(summarize)
}

/** One run with its series. Null when the id is unknown. */
export async function getRunView(id: string): Promise<RunView | null> {
  if (!runId.safeParse(id).success) return null
  const [run] = await db.select().from(arenaRuns).where(eq(arenaRuns.id, id))
  if (!run) return null

  const [agents, ticks, decisions] = await Promise.all([
    db
      .select()
      .from(arenaAgents)
      .where(eq(arenaAgents.runId, id))
      .orderBy(asc(arenaAgents.createdAt)),
    db
      .select()
      .from(arenaTicks)
      .where(eq(arenaTicks.runId, id))
      .orderBy(asc(arenaTicks.seq)),
    db
      .select()
      .from(arenaDecisions)
      .where(eq(arenaDecisions.runId, id))
      .orderBy(asc(arenaDecisions.seq)),
  ])
  const lastPrice = ticks.at(-1)?.price ?? 0
  const tickTimes = new Map(ticks.map((tick) => [tick.seq, tick.at]))
  const names = new Map(agents.map((agent) => [agent.id, agent.name]))

  const rows: AgentRow[] = agents.map((agent) => {
    const own = decisions.filter((decision) => decision.agentId === agent.id)
    const value = agent.cash + agent.btc * lastPrice
    const latencies = own.flatMap((d) =>
      d.latencyMs === null ? [] : [d.latencyMs]
    )
    return {
      id: agent.id,
      name: agent.name,
      kind: agent.kind,
      profile: agent.profile,
      equity: value,
      pnlPct: ((value - run.startingCash) / run.startingCash) * 100,
      cash: agent.cash,
      btc: agent.btc,
      trades: own.filter((d) => d.action !== "hold" && d.fraction > 0).length,
      errors: own.filter((d) => d.error !== null).length,
      avgLatencyMs: latencies.length
        ? Math.round(
            latencies.reduce((sum, ms) => sum + ms, 0) / latencies.length
          )
        : null,
      curve: own.map((d) => ({ seq: d.seq, equity: d.equity })),
    }
  })

  return {
    run: {
      ...summarize(run),
      symbol: run.symbol,
      interval: run.interval,
      startingCash: run.startingCash,
      feeRate: run.feeRate,
      ticks: run.ticks,
      endsAt: run.endsAt?.toISOString() ?? null,
      seed: run.seed,
      replayEnd: run.replayEnd?.toISOString() ?? null,
    },
    price: ticks.map((tick) => ({
      seq: tick.seq,
      at: tick.at.toISOString(),
      price: tick.price,
    })),
    agents: rows,
    decisions: decisions
      .slice(-60)
      .reverse()
      .map((d) => ({
        id: d.id,
        seq: d.seq,
        at: (tickTimes.get(d.seq) ?? d.createdAt).toISOString(),
        agent: names.get(d.agentId) ?? "?",
        action: d.action,
        fraction: d.fraction,
        price: d.price,
        equity: d.equity,
        reason: d.reason,
        error: d.error,
        latencyMs: d.latencyMs,
      })),
  }
}
