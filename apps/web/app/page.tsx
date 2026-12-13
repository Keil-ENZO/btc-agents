import { Badge } from "@workspace/ui/components/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"
import { BotIcon } from "lucide-react"
import Link from "next/link"

import { AutoRefresh } from "@/components/arena/auto-refresh"
import { agentColor } from "@/components/arena/colors"
import { Legend, LineChart } from "@/components/arena/line-chart"
import { getRunView, getRuns } from "@/dal/arena"

// Reads the database on every request: runs move while the page is open.
export const dynamic = "force-dynamic"

const STATUS = { running: "Running", done: "Done", failed: "Failed" } as const

const usd = (value: number) =>
  value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  })
const time = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
const pct = (value: number) => `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`
const tone = (value: number) =>
  value > 0
    ? "text-emerald-600 dark:text-emerald-400"
    : value < 0
      ? "text-red-600 dark:text-red-400"
      : ""

export default async function ArenaPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<string, string | string[] | undefined>>
}>) {
  const { run: requested } = await searchParams
  const runs = await getRuns()
  const selected = typeof requested === "string" ? requested : runs[0]?.id
  const view = selected ? await getRunView(selected) : null

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6">
      <header className="flex items-center gap-2">
        <BotIcon className="size-5" />
        <h1 className="text-lg font-semibold">BTC Agents</h1>
        <span className="text-sm text-muted-foreground">
          AI traders on live Bitcoin, paper money
        </span>
      </header>

      {view ? <RunPanel view={view} runs={runs} /> : <NoRun />}
    </div>
  )
}

function NoRun() {
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <BotIcon />
        </EmptyMedia>
        <EmptyTitle>No run yet</EmptyTitle>
        <EmptyDescription>
          Start one: <code className="font-mono">pnpm arena --mode live</code>
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

function RunPanel({
  view,
  runs,
}: {
  view: NonNullable<Awaited<ReturnType<typeof getRunView>>>
  runs: Awaited<ReturnType<typeof getRuns>>
}) {
  const { run, agents, price, decisions } = view
  const colored = agents.map((agent, i) => ({
    ...agent,
    color: agentColor(agent.kind, i),
  }))
  const ranked = [...colored].sort((a, b) => b.equity - a.equity)
  const first = price[0]?.price
  const last = price.at(-1)?.price
  const market = first && last ? ((last - first) / first) * 100 : 0

  return (
    <>
      {run.status === "running" && (
        <AutoRefresh seconds={run.mode === "live" ? 15 : 3} />
      )}

      <nav className="flex flex-wrap items-center gap-2">
        {runs.map((r) => (
          <Link
            key={r.id}
            href={`/?run=${r.id}`}
            className={`rounded-md border px-2.5 py-1 text-xs ${r.id === run.id ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
          >
            {r.name}
            {r.status === "running" && " ●"}
          </Link>
        ))}
      </nav>

      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Status" value={STATUS[run.status]} />
        <Stat
          label={`${run.symbol} · ${run.interval}`}
          value={last ? usd(last) : "—"}
        />
        <Stat
          label="Market over the run"
          value={pct(market)}
          className={tone(market)}
        />
        <Stat label="Ticks" value={String(price.length)} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Leaderboard</CardTitle>
          <CardDescription>
            Every agent starts with {usd(run.startingCash)} of paper money,{" "}
            {run.feeRate * 100}% fee per trade.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>Agent</TableHead>
                <TableHead className="text-right">Equity</TableHead>
                <TableHead className="text-right">PnL</TableHead>
                <TableHead className="text-right">vs market</TableHead>
                <TableHead className="text-right">Trades</TableHead>
                <TableHead className="text-right">In BTC</TableHead>
                <TableHead className="text-right">Avg latency</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ranked.map((agent, i) => {
                const exposure = agent.equity
                  ? ((agent.btc * (last ?? 0)) / agent.equity) * 100
                  : 0
                return (
                  <TableRow key={agent.id}>
                    <TableCell>{i + 1}</TableCell>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        <span
                          className="inline-block size-2.5 rounded-full"
                          style={{ backgroundColor: agent.color }}
                        />
                        {agent.name}
                        {agent.errors > 0 && (
                          <Badge variant="destructive">
                            {agent.errors} errors
                          </Badge>
                        )}
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {usd(agent.equity)}
                    </TableCell>
                    <TableCell
                      className={`text-right tabular-nums ${tone(agent.pnlPct)}`}
                    >
                      {pct(agent.pnlPct)}
                    </TableCell>
                    <TableCell
                      className={`text-right tabular-nums ${tone(agent.pnlPct - market)}`}
                    >
                      {pct(agent.pnlPct - market)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {agent.trades}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {exposure.toFixed(0)}%
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {agent.avgLatencyMs === null
                        ? "—"
                        : `${agent.avgLatencyMs} ms`}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Equity</CardTitle>
            <Legend series={colored} />
          </CardHeader>
          <CardContent>
            <LineChart
              format={usd}
              baseline={run.startingCash}
              series={colored.map((agent) => ({
                name: agent.name,
                color: agent.color,
                dashed: agent.kind !== "llm",
                points: agent.curve.map((p) => ({ x: p.seq, y: p.equity })),
              }))}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Price</CardTitle>
            <CardDescription>{run.symbol}</CardDescription>
          </CardHeader>
          <CardContent>
            <LineChart
              format={usd}
              series={[
                {
                  name: run.symbol,
                  color: "#f59e0b",
                  points: price.map((p) => ({ x: p.seq, y: p.price })),
                },
              ]}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Latest decisions</CardTitle>
          <CardDescription>What each agent did, and why.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Agent</TableHead>
                <TableHead>Action</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead className="text-right">Equity</TableHead>
                <TableHead>Reason</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {decisions.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="tabular-nums">{d.seq}</TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    {time(d.at)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{d.agent}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        d.action === "buy"
                          ? "default"
                          : d.action === "sell"
                            ? "destructive"
                            : "outline"
                      }
                    >
                      {d.action}
                      {d.action !== "hold" &&
                        ` ${Math.round(d.fraction * 100)}%`}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {usd(d.price)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {usd(d.equity)}
                  </TableCell>
                  <TableCell
                    className="max-w-md truncate text-xs text-muted-foreground"
                    title={d.error ?? d.reason ?? ""}
                  >
                    {d.error ? `⚠ ${d.error}` : d.reason}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  )
}

function Stat({
  label,
  value,
  className,
}: {
  label: string
  value: string
  className?: string
}) {
  return (
    <Card className="gap-1 py-4">
      <CardHeader className="px-4">
        <CardDescription>{label}</CardDescription>
        <CardTitle className={`text-2xl tabular-nums ${className ?? ""}`}>
          {value}
        </CardTitle>
      </CardHeader>
    </Card>
  )
}
