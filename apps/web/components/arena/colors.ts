// Fixed palette, readable on light and dark backgrounds.
const PALETTE = [
  "#3b82f6",
  "#10b981",
  "#ec4899",
  "#8b5cf6",
  "#06b6d4",
  "#ef4444",
  "#84cc16",
]

export function agentColor(kind: string, index: number): string {
  if (kind === "random") return "#9ca3af"
  if (kind === "hold") return "#f59e0b"
  return PALETTE[index % PALETTE.length]!
}
