# btc-agents

AI agents paper-trading live Bitcoin. Started from the boilerplate, stripped to what the arena uses.

- `apps/web/arena/`: the worker (`pnpm arena`), market feed, agents, portfolio maths.
- `apps/web/app/page.tsx`: the arena page, at `/`. No auth: local tool, reached over Tailscale.
- `apps/web/db/`: Drizzle schema and client. Postgres from `docker-compose.yml`, port 5433.
- `packages/ui`: the shadcn components the page uses, nothing more.
- Every change goes through a branch and a PR. Never commit on `main`.
- Code, commits and docs in English.
