import { describe, expect, it } from "vitest"

import { runParams } from "./params"

const base = {
  interval: "1m",
  models: [],
  startingCash: 10_000,
  feeRate: 0.001,
}

describe("run duration", () => {
  it("is accepted on a live run, and optional", () => {
    const live = { ...base, mode: "live" }
    expect(runParams.parse({ ...live, hours: "24" }).hours).toBe(24)
    expect(runParams.parse(live).hours).toBeUndefined()
  })

  it("is refused on a replay, at zero and above 30 days", () => {
    const replay = { ...base, mode: "replay", ticks: 10, hours: 4 }
    expect(runParams.safeParse(replay).success).toBe(false)
    for (const hours of [0, 721]) {
      const live = { ...base, mode: "live", hours }
      expect(runParams.safeParse(live).success).toBe(false)
    }
  })
})
