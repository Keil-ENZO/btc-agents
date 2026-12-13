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

Then, in another terminal:

```sh
pnpm arena --mode live                     # one tick per closed candle, until Ctrl-C
pnpm arena --mode replay --ticks 120       # last 120 candles, as fast as the agents answer
pnpm arena --models nemotron-3.5-lightning,devstral-small-2:24b   # one naked + one skilled agent per model
```

Options: `--interval 5m`, `--cash 10000`, `--fee 0.001`, `--name`, `--ollama <url>`.
The page refreshes itself while a run is going.

## Commands

| Command                                      | What it does                           |
| -------------------------------------------- | -------------------------------------- |
| `pnpm typecheck` · `pnpm lint` · `pnpm test` | TypeScript, ESLint, Vitest             |
| `pnpm --filter web db:generate`              | Migration from `apps/web/db/schema.ts` |
| `pnpm db:migrate`                            | Applies pending migrations             |
