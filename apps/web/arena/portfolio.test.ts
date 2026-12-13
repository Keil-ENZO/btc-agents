import { describe, expect, it } from "vitest"

import { rsi, sma } from "./indicators"
import { applyOrder, equity } from "./portfolio"

describe("applyOrder", () => {
  const start = { cash: 10_000, btc: 0 }

  it("spends the cash fraction, fee taken on the BTC bought", () => {
    const after = applyOrder(
      start,
      { action: "buy", fraction: 0.5 },
      50_000,
      0.001
    )
    expect(after.cash).toBe(5_000)
    expect(after.btc).toBeCloseTo((5_000 * 0.999) / 50_000)
  })

  it("returns the same portfolio when the order changes nothing", () => {
    expect(
      applyOrder(start, { action: "sell", fraction: 1 }, 50_000, 0.001)
    ).toBe(start)
    expect(
      applyOrder(start, { action: "buy", fraction: Number.NaN }, 50_000, 0.001)
    ).toBe(start)
  })

  it("a round trip loses twice the fee", () => {
    const bought = applyOrder(
      start,
      { action: "buy", fraction: 1 },
      50_000,
      0.001
    )
    const sold = applyOrder(
      bought,
      { action: "sell", fraction: 1 },
      50_000,
      0.001
    )
    expect(equity(sold, 50_000)).toBeCloseTo(10_000 * 0.999 * 0.999)
  })
})

describe("indicators", () => {
  it("sma and rsi on simple series", () => {
    expect(sma([1, 2, 3, 4], 2)).toBe(3.5)
    expect(sma([1], 2)).toBeNull()
    expect(rsi(Array.from({ length: 20 }, (_, i) => i))).toBe(100)
  })
})

describe("parisToDate", async () => {
  const { parisToDate } = await import("./paris-time")
  it("applies winter and summer offsets", () => {
    expect(parisToDate("2026-01-15T10:00")?.toISOString()).toBe(
      "2026-01-15T09:00:00.000Z"
    )
    expect(parisToDate("2026-07-15T10:00")?.toISOString()).toBe(
      "2026-07-15T08:00:00.000Z"
    )
    expect(parisToDate("nope")).toBeNull()
  })
})

describe("randomAgent", async () => {
  const { randomAgent } = await import("./agents")
  const context = (seq: number) => ({
    candles: [],
    price: 1,
    portfolio: { cash: 1, btc: 0 },
    startingCash: 1,
    feeRate: 0,
    seq,
  })
  it("rolls the same dice for the same seed and tick", async () => {
    const a = randomAgent("a", 7)
    const b = randomAgent("b", 7)
    for (const seq of [0, 5, 42]) {
      expect(await a.decide(context(seq))).toEqual(await b.decide(context(seq)))
    }
  })
})
