# One image: the Next server plus the arena workers it spawns (tsx, sources).
FROM node:24-bookworm-slim

WORKDIR /app
RUN corepack enable

COPY . .
RUN pnpm install --frozen-lockfile

# The build imports the db client, which only needs a URL to exist: it connects on first query.
RUN DATABASE_URL=postgres://build:build@localhost:5432/build pnpm --filter web build

ENV NODE_ENV=production
WORKDIR /app/apps/web
EXPOSE 3020

# Migrate, restart the workers of runs left running, then serve.
CMD ["sh", "-c", "node --import tsx db/migrate.ts && node --import tsx arena/resume.ts && exec node_modules/.bin/next start -p 3020"]
