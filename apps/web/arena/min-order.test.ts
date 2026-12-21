import { describe, expect, it } from "vitest"

import { applyOrder } from "./portfolio"

describe("minimum order size", () => {
  const portfolio = { cash: 100, btc: 0.001 } // 50 USDT of BTC at 50,000

  it("ignores buys and sells worth less than 10 USDT", () => {
    for (const order of [
      { action: "buy", fraction: 0.09 },
      { action: "sell", fraction: 0.19 },
    ] as const) {
      expect(applyOrder(portfolio, order, 50_000, 0.001)).toBe(portfolio)
    }
  })

  it("fills orders above it", () => {
    const bought = applyOrder(
      portfolio,
      { action: "buy", fraction: 0.11 },
      50_000,
      0.001
    )
    expect(bought.cash).toBeCloseTo(89)
    const sold = applyOrder(
      portfolio,
      { action: "sell", fraction: 0.21 },
      50_000,
      0.001
    )
    expect(sold.btc).toBeCloseTo(0.00079)
  })
})
