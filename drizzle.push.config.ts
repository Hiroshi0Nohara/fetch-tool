import { defineConfig } from "drizzle-kit";

/**
 * Schema-push config for hosts whose database URL is not the local default.
 *
 * `drizzle.config.json` keeps a committed local development URL. When the
 * database lives elsewhere (a socket path, a container, a managed instance),
 * run `npx drizzle-kit push --config=drizzle.push.config.ts` with
 * DATABASE_URL_DRIZZLE set, so no real credential has to enter a tracked file.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  dbCredentials: {
    url: process.env.DATABASE_URL_DRIZZLE ?? "postgresql://postgres:postgres@127.0.0.1:5432/app_db",
  },
});
