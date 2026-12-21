import { z } from "zod"

// What a new run accepts, from the page form or the CLI. Bounded: the page
// is reachable by anyone on the tailnet.

export const INTERVALS = ["1m", "3m", "5m", "15m", "30m", "1h", "4h"] as const

export const runParams = z
  .object({
    name: z.string().trim().max(80).optional(),
    mode: z.enum(["live", "replay"]),
    interval: z.enum(INTERVALS),
    /** Replay: candles to play. Live: optional cap, empty means until stopped. */
    ticks: z.coerce.number().int().min(1).max(900).optional(),
    /** Live only: the run stops by itself after that many hours. Empty means until stopped. */
    hours: z.coerce.number().positive().max(720).optional(),
    models: z.array(z.string().trim().min(1).max(100)).max(6),
    startingCash: z.coerce.number().min(100).max(10_000_000),
    /** Fee per trade as a fraction: 0.001 is 0.1%. */
    feeRate: z.coerce.number().min(0).max(0.05),
    /** Replay only: the window ends at the last candle closed by this instant. Default: now. */
    end: z.coerce.date().optional(),
    /** Seed of the Random agent. Default: drawn at creation, stored with the run. */
    seed: z.coerce.number().int().min(0).max(2_147_483_647).optional(),
  })
  .refine((p) => p.end === undefined || p.mode === "replay", {
    message: "only a replay takes an end date",
    path: ["end"],
  })
  .refine((p) => p.end === undefined || p.end.getTime() <= Date.now(), {
    message: "the end date is in the future",
    path: ["end"],
  })
  .refine((p) => p.hours === undefined || p.mode === "live", {
    message: "only a live run takes a duration",
    path: ["hours"],
  })
  .refine((p) => p.mode === "live" || p.ticks !== undefined, {
    message: "a replay needs a tick count",
    path: ["ticks"],
  })

export type RunParams = z.infer<typeof runParams>

export const OLLAMA_URL = process.env.OLLAMA_URL ?? "http://localhost:11434"

/** Models the local Ollama serves; empty when it does not answer. */
export async function listModels(): Promise<string[]> {
  try {
    const response = await fetch(`${OLLAMA_URL}/api/tags`, {
      signal: AbortSignal.timeout(3_000),
      cache: "no-store",
    })
    if (!response.ok) return []
    const body = (await response.json()) as { models?: { name: string }[] }
    return (body.models ?? []).map((m) => m.name.replace(/:latest$/, "")).sort()
  } catch {
    return []
  }
}
