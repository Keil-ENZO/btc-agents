// Paper portfolio arithmetic. Fills at the tick price, fee taken on the traded side.

export type Action = "buy" | "sell" | "hold"

export type Portfolio = { cash: number; btc: number }

export type Order = { action: Action; fraction: number }

/** Clamps the fraction to [0, 1]; NaN means nothing. */
function clamp(fraction: number): number {
  if (!Number.isFinite(fraction)) return 0
  return Math.min(1, Math.max(0, fraction))
}

/** The portfolio after `order` at `price`. A buy spends cash, a sell sells BTC. */
export function applyOrder(
  portfolio: Portfolio,
  order: Order,
  price: number,
  feeRate: number
): Portfolio {
  const fraction = clamp(order.fraction)
  if (order.action === "buy" && fraction > 0 && portfolio.cash > 0) {
    const spent = portfolio.cash * fraction
    return {
      cash: portfolio.cash - spent,
      btc: portfolio.btc + (spent * (1 - feeRate)) / price,
    }
  }
  if (order.action === "sell" && fraction > 0 && portfolio.btc > 0) {
    const sold = portfolio.btc * fraction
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
