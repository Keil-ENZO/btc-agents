// Plain indicators over closing prices, oldest first. Null when too few points.

export function sma(values: number[], period: number): number | null {
  if (values.length < period) return null
  const window = values.slice(-period)
  return window.reduce((sum, value) => sum + value, 0) / period
}

export function ema(values: number[], period: number): number | null {
  if (values.length < period) return null
  const k = 2 / (period + 1)
  let current = sma(values.slice(0, period), period) as number
  for (const value of values.slice(period))
    current = value * k + current * (1 - k)
  return current
}

/** Wilder's RSI. */
export function rsi(values: number[], period = 14): number | null {
  if (values.length <= period) return null
  let gain = 0
  let loss = 0
  for (let i = 1; i <= period; i++) {
    const change = values[i]! - values[i - 1]!
    if (change > 0) gain += change
    else loss -= change
  }
  gain /= period
  loss /= period
  for (let i = period + 1; i < values.length; i++) {
    const change = values[i]! - values[i - 1]!
    gain = (gain * (period - 1) + Math.max(change, 0)) / period
    loss = (loss * (period - 1) + Math.max(-change, 0)) / period
  }
  if (loss === 0) return 100
  return 100 - 100 / (1 + gain / loss)
}

/** Percent change between the value `back` points ago and the last one. */
export function change(values: number[], back: number): number | null {
  if (values.length <= back) return null
  const before = values[values.length - 1 - back]!
  return ((values[values.length - 1]! - before) / before) * 100
}
