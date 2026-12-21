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
docker compose up -d --build               # Postgres + the app, http://<host>:3020
```

The app container uses the host network: it reaches Ollama on `localhost:11434` and serves
port 3020 on every interface (Tailscale included). It restarts with the machine, migrates on
start, and restarts the workers of runs left running. Worker logs live in the `worker-logs`
volume: `docker exec btc-agents-web ls logs`.

After a code change: `docker compose up -d --build web`. To develop with hot reload instead,
stop the `web` container, then `pnpm install && pnpm dev` (needs `apps/web/.env`, see
`.env.example`).

Open the page, set the parameters under **New run** and start it. Each run has
**Pause**, **Resume**, **Stop** and **Delete**. A live run can take a **Duration**: it stops by itself at
that time, pauses and restarts included; continued after that, it runs until stopped. Random and Buy & hold always trade as baselines;
each checked Ollama model adds a naked and a skilled agent.

The page starts a detached worker per run (`apps/web/logs/<run>.log`). The run status in
Postgres is the control: the worker reads it every second, and an advisory lock keeps one
worker per run. Portfolios and the tick counter live in the database, so a paused or stopped
run resumes where it was.

The same from a terminal, inside the container:

```sh
docker exec -it btc-agents-web node --import tsx arena/run.ts --mode live              # until stopped; Ctrl-C pauses it
docker exec -it btc-agents-web node --import tsx arena/run.ts --mode replay --ticks 120
docker exec -it btc-agents-web node --import tsx arena/run.ts --run <id>               # resume a run
```

Options: `--hours 24` (live: stops by itself), `--interval 5m`, `--models a,b`, `--cash 10000`, `--fee 0.001`, `--name`,
`--end 2026-11-20T00:00Z` (replay: the window ends at the last candle closed by then),
`--seed 7` (the Random agent's dice; drawn and stored when omitted).

A replay is reproducible: the same interval, tick count, end date and seed give the same
prices and the same Random trades. Compare models on fixed windows, one model per run: two
models in one run make Ollama swap them in VRAM at every tick.
`OLLAMA_URL` overrides `http://localhost:11434`.

## Commands

| Command                                      | What it does                           |
| -------------------------------------------- | -------------------------------------- |
| `pnpm typecheck` · `pnpm lint` · `pnpm test` | TypeScript, ESLint, Vitest             |
| `pnpm --filter web db:generate`              | Migration from `apps/web/db/schema.ts` |
| `pnpm db:migrate`                            | Applies pending migrations             |
