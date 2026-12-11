"use client";

import { ChevronRight, Plus, Vote } from "lucide-react";
import {
  computeInitials,
  formatMoney,
  giftNeedsMemberVote,
  STATUS_LABELS,
  STATUS_ORDER,
  type AppSettings,
  type Gift,
  type GiftStatus,
  type Member,
  type Recipient,
} from "@/lib/types";
import { progressBarColor, StatusIcon } from "./status-helpers";

export function HomeTab({
  settings,
  activeMember,
  recipients,
  gifts,
  onJumpToGifts,
  onQuickAddForRecipient,
  onGoToSetup,
}: {
  settings: AppSettings;
  activeMember: Member | null;
  recipients: Recipient[];
  gifts: Gift[];
  onJumpToGifts: (statusFilter: string, recipientId: string) => void;
  onQuickAddForRecipient: (recipientId: string) => void;
  onGoToSetup: () => void;
}) {
  const counts: Record<GiftStatus, number> = {
    idea: 0,
    bought: 0,
    arrived: 0,
    wrapped: 0,
  };
  let committedCents = 0;
  let plannedCents = 0;
  let unvotedCount = 0;

  for (const g of gifts) {
    counts[g.status] = (counts[g.status] || 0) + 1;
    if (g.status === "idea") plannedCents += g.priceCents;
    else committedCents += g.priceCents;
    if (giftNeedsMemberVote(g, activeMember?.id || null)) {
      unvotedCount += 1;
    }
  }

  const ratio =
    settings.totalBudgetCents > 0
      ? committedCents / settings.totalBudgetCents
      : 0;
  const pct = Math.min(100, Math.round(ratio * 100));
  const remainingCents = settings.totalBudgetCents - committedCents;

  return (
    <div className="p-4 pb-28 space-y-4">
      {unvotedCount > 0 && (
        <button
          type="button"
          onClick={() => onJumpToGifts("needs_vote", "all")}
          className="w-full bg-[var(--card)] border border-[var(--primary)] rounded-2xl p-3.5 flex items-center justify-between gap-3 text-left active:scale-[0.99] transition"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-[var(--primary)] flex items-center justify-center shrink-0">
              <Vote className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div>
              <div className="text-xs font-bold">
                {unvotedCount} idea{unvotedCount === 1 ? "" : "s"} waiting for{" "}
                {activeMember ? `${activeMember.name}'s` : "your"} vote
              </div>
              <div className="text-xs text-[var(--muted)]">
                Review links and vote Like or Pass
              </div>
            </div>
          </div>
          <ChevronRight
            className="w-4 h-4 text-[var(--primary)] shrink-0"
            strokeWidth={1.75}
          />
        </button>
      )}

      {/* Total Budget Card */}
      <section className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-[var(--muted)]">
              Total Committed Spend
            </div>
            <div className="text-2xl font-bold tabular-nums mt-0.5">
              {formatMoney(committedCents, settings.currencySymbol)}{" "}
              <span className="text-sm font-normal text-[var(--muted)]">
                / {formatMoney(settings.totalBudgetCents, settings.currencySymbol)}
              </span>
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums border bg-[var(--surface)] ${
              remainingCents >= 0
                ? "border-[var(--success)] text-[var(--success)]"
                : "border-[var(--danger)] text-[var(--danger)]"
            }`}
          >
            {remainingCents >= 0
              ? `${formatMoney(remainingCents, settings.currencySymbol)} left`
              : `${formatMoney(Math.abs(remainingCents), settings.currencySymbol)} over`}
          </span>
        </div>

        <div className="w-full h-2.5 rounded-full bg-[var(--surface)] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${progressBarColor(ratio)}`}
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-xs text-[var(--muted)] tabular-nums">
          <span>{pct}% of budget used</span>
          <span>
            +{formatMoney(plannedCents, settings.currencySymbol)} in Ideas
          </span>
        </div>
      </section>

      {/* Pipeline Strip */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
            Gift Pipeline
          </h2>
          <button
            type="button"
            onClick={() => onJumpToGifts("all", "all")}
            className="text-xs font-medium text-[var(--link)]"
          >
            View all ({gifts.length})
          </button>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {STATUS_ORDER.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => onJumpToGifts(status, "all")}
              className="p-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-left active:scale-95 transition"
            >
              <div className="flex items-center justify-between">
                <StatusIcon
                  status={status}
                  className="w-4 h-4 text-[var(--muted)]"
                />
                <span className="text-base font-bold tabular-nums">
                  {counts[status]}
                </span>
              </div>
              <div className="text-xs text-[var(--muted)] mt-1.5">
                {STATUS_LABELS[status]}
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Recipients List */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
          Recipients
        </h2>
        {recipients.length === 0 ? (
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-6 text-center space-y-3">
            <p className="text-xs text-[var(--muted)]">
              Your {settings.activeYear} list is clean and ready. Add the people you&apos;re buying for and your household shoppers to get started.
            </p>
            <button
              type="button"
              onClick={onGoToSetup}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
              <span>Set up recipients &amp; budgets</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {recipients.map((r) => {
              const rGifts = gifts.filter((g) => g.recipientId === r.id);
              const spentCents = rGifts
                .filter((g) => g.status !== "idea")
                .reduce((sum, g) => sum + g.priceCents, 0);
              const ideaCents = rGifts
                .filter((g) => g.status === "idea")
                .reduce((sum, g) => sum + g.priceCents, 0);
              const wrappedCount = rGifts.filter(
                (g) => g.status === "wrapped"
              ).length;
              const rRatio =
                r.budgetCents > 0 ? spentCents / r.budgetCents : 0;
              const rPct = Math.min(100, Math.round(rRatio * 100));

              return (
                <div
                  key={r.id}
                  className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onJumpToGifts("all", r.id)}
                      className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-xs font-bold shrink-0">
                        {computeInitials(r.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold truncate">
                            {r.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded text-xs bg-[var(--surface)] text-[var(--muted)]">
                            {r.groupLabel}
                          </span>
                        </div>
                        <div className="text-xs text-[var(--muted)]">
                          {wrappedCount}/{rGifts.length} wrapped
                          {ideaCents > 0
                            ? ` • +${formatMoney(ideaCents, settings.currencySymbol)} ideas`
                            : ""}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickAddForRecipient(r.id)}
                      aria-label={`Add gift for ${r.name}`}
                      className="w-9 h-9 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center shrink-0"
                    >
                      <Plus className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  </div>

                  <div className="space-y-1">
                    <div className="flex justify-between text-xs tabular-nums">
                      <span className="font-medium">
                        {formatMoney(spentCents, settings.currencySymbol)} spent
                      </span>
                      <span className="text-[var(--muted)]">
                        of {formatMoney(r.budgetCents, settings.currencySymbol)}
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[var(--surface)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${progressBarColor(rRatio)}`}
                        style={{ width: `${rPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
