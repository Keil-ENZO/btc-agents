import { z } from "zod"

import { change, ema, rsi, sma } from "./indicators"
import type { Candle } from "./market"
import {
  type Action,
  equity,
  MIN_ORDER_USDT,
  type Portfolio,
} from "./portfolio"

// The traders. Each one sees the same closed candles and its own portfolio,
// and answers one order per tick.

export type Context = {
  candles: Candle[]
  price: number
  portfolio: Portfolio
  startingCash: number
  feeRate: number
  seq: number
}

export type Decision = {
  action: Action
  fraction: number
  reason: string
}

export type Agent = {
  name: string
  decide(context: Context): Promise<Decision>
}

export type AgentSpec =
  | { kind: "random"; name: string }
  | { kind: "hold"; name: string }
  | { kind: "llm"; name: string; model: string; profile: "naked" | "skilled" }

/** Deterministic PRNG (mulberry32): the same seed gives the same sequence. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Coin flip trader: the floor every other agent must beat. Seeded per tick,
 * so a run replays the same dice whatever pauses and resumes happened.
 */
export function randomAgent(name: string, seed: number): Agent {
  return {
    name,
    async decide({ seq }) {
      const random = mulberry32(Math.imul(seed, 1_000_003) + seq)
      const roll = random()
      const fraction = 0.1 + random() * 0.4
      if (roll < 1 / 3) return { action: "buy", fraction, reason: "dice" }
      if (roll < 2 / 3) return { action: "sell", fraction, reason: "dice" }
      return { action: "hold", fraction: 0, reason: "dice" }
    },
  }
}

/** Buys everything on the first tick, then never moves: the market itself. */
export function holdAgent(name: string): Agent {
  return {
    name,
    async decide({ seq }) {
      return seq === 0
        ? { action: "buy", fraction: 1, reason: "buy and hold" }
        : { action: "hold", fraction: 0, reason: "buy and hold" }
    },
  }
}

const answerSchema = z.object({
  action: z.enum(["buy", "sell", "hold"]),
  fraction: z.number().min(0).max(1),
  reason: z.string().max(400),
})

/** JSON schema handed to Ollama's structured output. */
const ANSWER_FORMAT = {
  type: "object",
  properties: {
    action: { type: "string", enum: ["buy", "sell", "hold"] },
    fraction: { type: "number", minimum: 0, maximum: 1 },
    reason: { type: "string" },
  },
  required: ["action", "fraction", "reason"],
}

const BASE_RULES = `You trade BTC/USDT with paper money.
Each tick you answer one order as JSON: {"action": "buy" | "sell" | "hold", "fraction": 0..1, "reason": "..."}.
- buy: spend that fraction of your USDT cash on BTC.
- sell: sell that fraction of your BTC.
- hold: do nothing, fraction 0.
Every trade pays a fee. Orders worth less than ${MIN_ORDER_USDT} USDT are ignored. Your goal is to end with more equity than you started with.
Keep the reason to one short sentence.`

const SKILLED_STRATEGY = `Strategy you follow:
- The trend and your share in BTC are given to you each tick. They decide the order:
  - Trend up: buy if you are under 75% in BTC, otherwise hold.
  - Trend down: sell if you are over 25% in BTC, otherwise hold.
  - Trend mixed: hold.
- Your past profit or loss is never a reason to trade: only the trend is.
- RSI above 70 is overbought, below 30 oversold: never buy into overbought, never sell into oversold.
- Size in steps of 0.25 to 0.5, never all in at once.`

/** Up: price > EMA20 > SMA50. Down: the reverse. Mixed otherwise. */
export function trend(closes: number[]): "up" | "down" | "mixed" | null {
  const price = closes[closes.length - 1]
  const fast = ema(closes, 20)
  const slow = sma(closes, 50)
  if (price === undefined || fast === null || slow === null) return null
  if (price > fast && fast > slow) return "up"
  if (price < fast && fast < slow) return "down"
  return "mixed"
}

function round(value: number, digits = 2): number {
  return Number(value.toFixed(digits))
}

/** The user message: what the agent sees at this tick. */
export function describeTick(
  context: Context,
  profile: "naked" | "skilled"
): string {
  const closes = context.candles.map((candle) => candle.close)
  const value = equity(context.portfolio, context.price)
  const lines = [
    `Tick ${context.seq}. Price: ${round(context.price)} USDT. Fee: ${context.feeRate * 100}% per trade.`,
    `Portfolio: ${round(context.portfolio.cash)} USDT cash, ${context.portfolio.btc.toFixed(6)} BTC.`,
    `Equity: ${round(value)} USDT (start ${context.startingCash}, ${round(((value - context.startingCash) / context.startingCash) * 100)}%).`,
    `Last ${Math.min(30, closes.length)} closes, oldest first: ${closes
      .slice(-30)
      .map((close) => round(close, 0))
      .join(", ")}.`,
  ]
  if (profile === "skilled") {
    const fmt = (v: number | null) => (v === null ? "n/a" : String(round(v)))
    const inBtc = value > 0 ? (1 - context.portfolio.cash / value) * 100 : 0
    lines.push(
      `Trend: ${trend(closes) ?? "n/a"}. Currently ${round(inBtc, 0)}% in BTC, ${round(100 - inBtc, 0)}% in cash.`,
      `Indicators: EMA20 ${fmt(ema(closes, 20))}, SMA50 ${fmt(sma(closes, 50))}, RSI14 ${fmt(rsi(closes, 14))}, change 10 ticks ${fmt(change(closes, 10))}%, change 30 ticks ${fmt(change(closes, 30))}%.`
    )
  }
  return lines.join("\n")
}

/** A model served by the local Ollama. `naked`: prices only. `skilled`: indicators and a strategy. */
export function llmAgent(
  name: string,
  model: string,
  profile: "naked" | "skilled",
  ollamaUrl: string
): Agent {
  const system =
    profile === "skilled" ? `${BASE_RULES}\n\n${SKILLED_STRATEGY}` : BASE_RULES
  return {
    name,
    async decide(context) {
      const response = await fetch(`${ollamaUrl}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: AbortSignal.timeout(120_000),
        body: JSON.stringify({
          model,
          stream: false,
          think: false,
          format: ANSWER_FORMAT,
          options: { temperature: 0.2 },
          messages: [
            { role: "system", content: system },
            { role: "user", content: describeTick(context, profile) },
          ],
        }),
      })
      if (!response.ok) {
        throw new Error(`ollama: ${response.status} ${await response.text()}`)
      }
      const body = (await response.json()) as { message?: { content?: string } }
      const answer = answerSchema.parse(JSON.parse(body.message?.content ?? ""))
      return answer.action === "hold" ? { ...answer, fraction: 0 } : answer
    },
  }
}

export function buildAgent(
  spec: AgentSpec,
  ollamaUrl: string,
  seed: number
): Agent {
  switch (spec.kind) {
    case "random":
      return randomAgent(spec.name, seed)
    case "hold":
      return holdAgent(spec.name)
    case "llm":
      return llmAgent(spec.name, spec.model, spec.profile, ollamaUrl)
  }
}
