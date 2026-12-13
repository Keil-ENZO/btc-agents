import { eq } from "drizzle-orm"
import { parseArgs } from "node:util"

import { db, pool } from "../db/client"
import {
  arenaAgents,
  arenaDecisions,
  arenaRuns,
  arenaTicks,
} from "../db/schema"
import { type Agent, type AgentSpec, buildAgent } from "./agents"
import { type Candle, closedOnly, fetchCandles, intervalMs } from "./market"
import { applyOrder, equity, type Portfolio } from "./portfolio"

// Starts a run and drives it to the end.
// Run from apps/web: pnpm arena --mode replay --ticks 120
//                    pnpm arena --mode live

const WINDOW = 60

const { values: args } = parseArgs({
  options: {
    mode: { type: "string", default: "replay" },
    ticks: { type: "string" },
    interval: { type: "string", default: "1m" },
    symbol: { type: "string", default: "BTCUSDT" },
    models: { type: "string", default: "nemotron-3.5-lightning" },
    cash: { type: "string", default: "10000" },
    fee: { type: "string", default: "0.001" },
    name: { type: "string" },
    ollama: { type: "string", default: "http://localhost:11434" },
  },
})

type LiveAgent = { id: string; agent: Agent; portfolio: Portfolio }

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function specs(models: string[]): AgentSpec[] {
  return [
    { kind: "random", name: "Random" },
    { kind: "hold", name: "Buy & hold" },
    ...models.flatMap((model): AgentSpec[] => [
      { kind: "llm", name: `${model} · naked`, model, profile: "naked" },
      { kind: "llm", name: `${model} · skilled`, model, profile: "skilled" },
    ]),
  ]
}

async function playTick(
  run: typeof arenaRuns.$inferSelect,
  agents: LiveAgent[],
  window: Candle[],
  seq: number
) {
  const last = window[window.length - 1]!
  const price = last.close
  await db.insert(arenaTicks).values({
    runId: run.id,
    seq,
    at: new Date(last.closeTime),
    price,
  })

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
    // An order that changed nothing (selling with no BTC, a 0% buy) is a hold.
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

async function main() {
  const mode = args.mode === "live" ? "live" : "replay"
  const interval = args.interval!
  const step = intervalMs(interval)
  const ticks = args.ticks
    ? Number(args.ticks)
    : mode === "replay"
      ? 120
      : Infinity
  const startingCash = Number(args.cash)
  const feeRate = Number(args.fee)
  const models = args
    .models!.split(",")
    .map((m) => m.trim())
    .filter(Boolean)

  const setStatus = (id: string, status: "done" | "failed") =>
    db.update(arenaRuns).set({ status }).where(eq(arenaRuns.id, id))

  const [run] = await db
    .insert(arenaRuns)
    .values({
      name:
        args.name ??
        `${mode} ${interval} · ${new Date().toISOString().slice(0, 16).replace("T", " ")}`,
      mode,
      symbol: args.symbol!,
      interval,
      startingCash,
      feeRate,
    })
    .returning()
  if (!run) throw new Error("run not created")

  const agents: LiveAgent[] = []
  for (const spec of specs(models)) {
    const [row] = await db
      .insert(arenaAgents)
      .values({
        runId: run.id,
        name: spec.name,
        kind: spec.kind,
        model: spec.kind === "llm" ? spec.model : null,
        profile: spec.kind === "llm" ? spec.profile : null,
        cash: startingCash,
      })
      .returning()
    agents.push({
      id: row!.id,
      agent: buildAgent(spec, args.ollama!),
      portfolio: { cash: startingCash, btc: 0 },
    })
  }
  console.log(`run ${run.id} (${mode}, ${agents.length} agents)`)

  let stopping = false
  process.on("SIGINT", () => {
    if (stopping) process.exit(130)
    stopping = true
    console.log("\nstopping after this tick…")
  })

  try {
    if (mode === "replay") {
      const candles = closedOnly(
        await fetchCandles(run.symbol, interval, ticks + WINDOW + 1)
      )
      for (let i = WINDOW; i < candles.length && !stopping; i++) {
        await playTick(
          run,
          agents,
          candles.slice(i - WINDOW + 1, i + 1),
          i - WINDOW
        )
      }
    } else {
      let lastClose = 0
      for (let seq = 0; seq < ticks && !stopping;) {
        const window = closedOnly(
          await fetchCandles(run.symbol, interval, WINDOW + 1)
        ).slice(-WINDOW)
        const last = window[window.length - 1]!
        if (last.closeTime > lastClose) {
          lastClose = last.closeTime
          await playTick(run, agents, window, seq++)
        }
        // Wake up just after the next candle closes.
        const wait = lastClose + step + 1_500 - Date.now()
        for (let waited = 0; waited < wait && !stopping; waited += 1_000)
          await sleep(1_000)
      }
    }
    await setStatus(run.id, "done")
    console.log("run done")
  } catch (error) {
    await setStatus(run.id, "failed")
    throw error
  }
}

main()
  .catch((error: unknown) => {
    console.error("arena: failed", error)
    process.exitCode = 1
  })
  .finally(() => pool.end())
