import { describe, expect, it } from "vitest"

import { describeTick, trend } from "./agents"

const rising = Array.from({ length: 60 }, (_, i) => 100 + i)

describe("trend", () => {
  it("reads up, down, mixed and too short", () => {
    expect(trend(rising)).toBe("up")
    expect(trend([...rising].reverse())).toBe("down")
    expect(trend([...rising, 100])).toBe("mixed")
    expect(trend([1, 2, 3])).toBeNull()
  })
})

describe("describeTick", () => {
  const context = {
    candles: rising.map((close, i) => ({
      openTime: i,
      closeTime: i,
      open: close,
      high: close,
      low: close,
      close,
      volume: 1,
    })),
    price: 100,
    portfolio: { cash: 750, btc: 2.5 },
    startingCash: 1_000,
    feeRate: 0.001,
    seq: 0,
  }

  it("gives the trend and the exposure to the skilled profile only", () => {
    expect(describeTick(context, "skilled")).toContain(
      "Trend: up. Currently 25% in BTC, 75% in cash."
    )
    expect(describeTick(context, "naked")).not.toContain("Trend:")
  })
})
