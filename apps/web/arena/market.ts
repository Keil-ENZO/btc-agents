// Public Binance market data: no key, no account. Spot klines only.

const BINANCE = "https://api.binance.com/api/v3/klines"

export type Candle = {
  openTime: number
  closeTime: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

type RawKline = [
  number,
  string,
  string,
  string,
  string,
  string,
  number,
  ...unknown[],
]

/** Binance refused the request itself: trying again would not help. */
export class BadRequestError extends Error {}

/** The last `limit` candles (max 1000), closing before `endTime` when given. */
export async function fetchCandles(
  symbol: string,
  interval: string,
  limit: number,
  endTime?: number
): Promise<Candle[]> {
  const url = new URL(BINANCE)
  url.searchParams.set("symbol", symbol)
  url.searchParams.set("interval", interval)
  url.searchParams.set("limit", String(Math.min(limit, 1000)))
  if (endTime !== undefined) url.searchParams.set("endTime", String(endTime))

  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) })
  if (!response.ok) {
    const message = `binance: ${response.status} ${await response.text()}`
    // 429 and 418 are rate limits: they pass.
    const refused =
      response.status < 500 &&
      response.status !== 429 &&
      response.status !== 418
    throw refused ? new BadRequestError(message) : new Error(message)
  }
  const rows = (await response.json()) as RawKline[]
  return rows.map(([openTime, open, high, low, close, volume, closeTime]) => ({
    openTime,
    closeTime,
    open: Number(open),
    high: Number(high),
    low: Number(low),
    close: Number(close),
    volume: Number(volume),
  }))
}

/** Candles fully closed at `now`: Binance returns the open one last. */
export function closedOnly(candles: Candle[], now = Date.now()): Candle[] {
  return candles.filter((candle) => candle.closeTime < now)
}

/** Duration of one interval in milliseconds (`1m`, `5m`, `1h`, `1d`). */
export function intervalMs(interval: string): number {
  const match = /^(\d+)([mhd])$/.exec(interval)
  if (!match) throw new Error(`unsupported interval: ${interval}`)
  const unit = { m: 60_000, h: 3_600_000, d: 86_400_000 }[
    match[2] as "m" | "h" | "d"
  ]
  return Number(match[1]) * unit
}
