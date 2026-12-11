import { localRepo } from "./local-repo";
import { postgresRepo } from "./postgres-repo";
import type { TrackerRepository } from "./repo-types";

export function getDatabaseUrl(): string {
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.NEON_DATABASE_URL ||
    ""
  ).trim();
}

export function isDatabaseConfigured(): boolean {
  return getDatabaseUrl().length > 0;
}

export function getRepository(): TrackerRepository {
  if (isDatabaseConfigured()) {
    return postgresRepo;
  }
  if (process.env.VERCEL === "1") {
    throw new Error(
      "DATABASE_URL is missing on Vercel. Add Neon Postgres (free tier) from Vercel Storage / Marketplace."
    );
  }
  return localRepo;
}
