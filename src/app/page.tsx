import { Database } from "lucide-react";
import { PinGate } from "@/components/pin-gate";
import { TrackerApp } from "@/components/tracker-app";
import {
  getActiveMemberIdCookie,
  getSecurityWarnings,
  isSessionUnlocked,
} from "@/lib/auth";
import { getRepository, isDatabaseConfigured } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const isProdMissingDb =
    process.env.VERCEL === "1" && !isDatabaseConfigured();

  if (isProdMissingDb) {
    return (
      <main className="min-h-dvh flex items-center justify-center p-4 bg-[var(--bg)]">
        <div className="w-full max-w-md bg-[var(--card)] border border-[var(--border)] rounded-3xl p-6 space-y-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--primary)]">
            <Database className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <h1 className="text-base font-bold">Connect Free Neon Postgres on Vercel</h1>
          <p className="text-xs text-[var(--muted)] leading-relaxed">
            This deployment does not have a <code className="px-1 py-0.5 rounded bg-[var(--surface)]">DATABASE_URL</code> environment variable yet.
          </p>
          <ol className="text-xs text-[var(--muted)] space-y-1.5 list-decimal list-inside">
            <li>Open your project in the Vercel dashboard.</li>
            <li>Go to <strong>Storage → Browse Marketplace → Neon Postgres (Free)</strong>.</li>
            <li>Connect it to this project, set <code className="px-1 py-0.5 rounded bg-[var(--surface)]">HOUSEHOLD_PIN</code> and <code className="px-1 py-0.5 rounded bg-[var(--surface)]">AUTH_SECRET</code>, and redeploy.</li>
          </ol>
        </div>
      </main>
    );
  }

  const repo = getRepository();
  const unlocked = await isSessionUnlocked();
  const activeMemberId = await getActiveMemberIdCookie();

  if (!unlocked) {
    const members = await repo.getMembers();
    return <PinGate members={members} initialMemberId={activeMemberId} />;
  }

  const resolvedParams = await searchParams;
  const requestedYear = resolvedParams.year
    ? Number.parseInt(resolvedParams.year, 10)
    : undefined;
  const snapshot = await repo.getSnapshot(
    Number.isFinite(requestedYear) ? requestedYear : undefined
  );
  const selectedYear = Number.isFinite(requestedYear)
    ? (requestedYear as number)
    : snapshot.settings.activeYear;

  return (
    <TrackerApp
      initialSnapshot={snapshot}
      initialMemberId={activeMemberId}
      selectedYear={selectedYear}
      securityWarnings={getSecurityWarnings()}
    />
  );
}
