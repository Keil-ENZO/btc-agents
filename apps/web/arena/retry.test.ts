import { afterEach, describe, expect, it, vi } from "vitest"

import { BadRequestError, fetchCandles } from "./market"
import { untilOnline } from "./retry"

afterEach(() => vi.restoreAllMocks())

describe("untilOnline", () => {
  it("retries with growing delays until the feed answers", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const load = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValue("candles")
    const wait = vi.fn().mockResolvedValue(true)
    expect(await untilOnline(load, wait)).toBe("candles")
    expect(wait.mock.calls).toEqual([[2_000], [4_000]])
  })

  it("gives up when the run is stopped", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const load = vi.fn().mockRejectedValue(new TypeError("fetch failed"))
    expect(await untilOnline(load, async () => false)).toBeNull()
    expect(load).toHaveBeenCalledTimes(1)
  })

  it("does not retry a refused request", async () => {
    const load = vi.fn().mockRejectedValue(new BadRequestError("binance: 400"))
    await expect(untilOnline(load, async () => true)).rejects.toThrow("400")
    expect(load).toHaveBeenCalledTimes(1)
  })
})

describe("fetchCandles", () => {
  it.each([
    [400, true],
    [429, false],
    [503, false],
  ])("status %i refused: %s", async (status, refused) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("no", { status })
    )
    const error = await fetchCandles("BTCUSDT", "1m", 1).catch((e) => e)
    expect(error).toBeInstanceOf(Error)
    expect(error instanceof BadRequestError).toBe(refused)
  })
})
