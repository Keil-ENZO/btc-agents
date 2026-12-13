/**
 * The instant a Paris wall-clock time (`YYYY-MM-DDTHH:mm`, as a datetime-local
 * input sends it) stands for, DST included. Null when the text is not one.
 */
export function parisToDate(local: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local)
  if (!match) return null
  const [y, mo, d, h, mi] = match.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ]
  const asUtc = Date.UTC(y, mo - 1, d, h, mi)
  // Paris offset at that instant: format the UTC guess in Paris, measure the gap.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Paris",
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(asUtc))
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value)
  const shown = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute")
  )
  return new Date(asUtc - (shown - asUtc))
}
