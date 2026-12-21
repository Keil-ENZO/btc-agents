// Paper portfolio arithmetic. Fills at the tick price, fee taken on the traded side.

export type Action = "buy" | "sell" | "hold"

export type Portfolio = { cash: number; btc: number }

export type Order = { action: Action; fraction: number }

/** Smaller orders are ignored, as on a real exchange. */
export const MIN_ORDER_USDT = 10

/** Clamps the fraction to [0, 1]; NaN means nothing. */
function clamp(fraction: number): number {
  if (!Number.isFinite(fraction)) return 0
  return Math.min(1, Math.max(0, fraction))
}

/**
 * The portfolio after `order` at `price`. A buy spends cash, a sell sells BTC.
 * An order under MIN_ORDER_USDT returns the same portfolio.
 */
export function applyOrder(
  portfolio: Portfolio,
  order: Order,
  price: number,
  feeRate: number
): Portfolio {
  const fraction = clamp(order.fraction)
  if (order.action === "buy") {
    const spent = portfolio.cash * fraction
    if (spent < MIN_ORDER_USDT) return portfolio
    return {
      cash: portfolio.cash - spent,
      btc: portfolio.btc + (spent * (1 - feeRate)) / price,
    }
  }
  if (order.action === "sell") {
    const sold = portfolio.btc * fraction
    if (sold * price < MIN_ORDER_USDT) return portfolio
    return {
      cash: portfolio.cash + sold * price * (1 - feeRate),
      btc: portfolio.btc - sold,
    }
  }
  return portfolio
}

export function equity(portfolio: Portfolio, price: number): number {
  return portfolio.cash + portfolio.btc * price
}
