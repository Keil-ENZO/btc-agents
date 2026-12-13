# btc-agents

AI agents paper-trading live Bitcoin, side by side. Every agent starts with the same paper cash,
sees the same Binance candles and answers one order per tick. The page ranks them.

| Agent               | What it sees                                                    | Role                 |
| ------------------- | --------------------------------------------------------------- | -------------------- |
| Random              | nothing                                                         | the floor            |
| Buy & hold          | nothing                                                         | the market           |
| `<model> · naked`   | last 30 closes and its portfolio                                | an LLM left alone    |
| `<model> · skilled` | the same, plus EMA20, SMA50, RSI14 and a strategy in the prompt | an LLM with a method |

LLMs run on the local Ollama (`localhost:11434`). Prices come from Binance public klines: no key.

## Run

```sh
pnpm install
cp apps/web/.env.example apps/web/.env
pnpm bootstrap                             # Postgres on 5433, migrations
pnpm dev                                   # http://localhost:3020
```

Open the page, set the parameters under **New run** and start it. Each run has
**Pause**, **Resume**, **Stop** and **Delete**. Random and Buy & hold always trade as baselines;
each checked Ollama model adds a naked and a skilled agent.

The page starts a detached worker per run (`apps/web/logs/<run>.log`). The run status in
Postgres is the control: the worker reads it every second, and an advisory lock keeps one
worker per run. Portfolios and the tick counter live in the database, so a paused or stopped
run resumes where it was.

The same from a terminal:

```sh
pnpm arena --mode live                     # new live run, until stopped; Ctrl-C pauses it
pnpm arena --mode replay --ticks 120       # replay of the last 120 candles
pnpm arena --run <id>                      # resume a run
```

Options: `--interval 5m`, `--models a,b`, `--cash 10000`, `--fee 0.001`, `--name`.
`OLLAMA_URL` overrides `http://localhost:11434`.

## Commands

| Command                                      | What it does                           |
| -------------------------------------------- | -------------------------------------- |
| `pnpm typecheck` · `pnpm lint` · `pnpm test` | TypeScript, ESLint, Vitest             |
| `pnpm --filter web db:generate`              | Migration from `apps/web/db/schema.ts` |
| `pnpm db:migrate`                            | Applies pending migrations             |
