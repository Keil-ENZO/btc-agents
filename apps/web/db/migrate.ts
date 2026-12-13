import { migrate } from "drizzle-orm/node-postgres/migrator"

import { db, pool } from "./client"

// Applies the pending migrations under drizzle/. Idempotent.
migrate(db, { migrationsFolder: "./drizzle" })
  .then(() => console.log("migrations: up to date"))
  .catch((error: unknown) => {
    console.error("migrations: failed", error)
    process.exitCode = 1
  })
  .finally(() => pool.end())
