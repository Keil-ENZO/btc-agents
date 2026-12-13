import { db } from "../db/client"
import { arenaAgents, arenaRuns } from "../db/schema"
import type { AgentSpec } from "./agents"
import { closedOnly, fetchCandles } from "./market"
import type { RunParams } from "./params"

export const SYMBOL = "BTCUSDT"

export function specs(models: string[]): AgentSpec[] {
  return [
    { kind: "random", name: "Random" },
    { kind: "hold", name: "Buy & hold" },
    ...models.flatMap((model): AgentSpec[] => [
      { kind: "llm", name: `${model} · naked`, model, profile: "naked" },
      { kind: "llm", name: `${model} · skilled`, model, profile: "skilled" },
    ]),
  ]
}

/** Creates a run and its agents, status running. Returns the run id. */
export async function createRun(params: RunParams): Promise<string> {
  let replayEnd: Date | null = null
  if (params.mode === "replay") {
    const [last] = closedOnly(
      await fetchCandles(SYMBOL, params.interval, 2)
    ).slice(-1)
    if (!last) throw new Error("binance: no closed candle")
    replayEnd = new Date(last.closeTime)
  }
  const stamp = new Date().toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "short",
    timeStyle: "short",
  })

  return db.transaction(async (tx) => {
    const [run] = await tx
      .insert(arenaRuns)
      .values({
        name: params.name || `${params.mode} ${params.interval} · ${stamp}`,
        mode: params.mode,
        symbol: SYMBOL,
        interval: params.interval,
        startingCash: params.startingCash,
        feeRate: params.feeRate,
        ticks: params.ticks ?? null,
        replayEnd,
      })
      .returning({ id: arenaRuns.id })
    if (!run) throw new Error("run not created")

    await tx.insert(arenaAgents).values(
      specs(params.models).map((spec) => ({
        runId: run.id,
        name: spec.name,
        kind: spec.kind,
        model: spec.kind === "llm" ? spec.model : null,
        profile: spec.kind === "llm" ? spec.profile : null,
        cash: params.startingCash,
      }))
    )
    return run.id
  })
}
