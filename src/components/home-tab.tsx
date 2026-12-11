"use client";

import { ArrowRight, CalendarDays, ChevronRight, Plus, Users, Vote } from "lucide-react";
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
  selectedYear,
  countdownLabel,
  onAddGift,
  activeMember,
  recipients,
  gifts,
  onJumpToGifts,
  onQuickAddForRecipient,
  onGoToSetup,
}: {
  settings: AppSettings;
  selectedYear: number;
  countdownLabel: string;
  onAddGift: () => void;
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
  const pct = Math.round(ratio * 100);
  const remainingCents = settings.totalBudgetCents - committedCents;

  return (
    <div className="dashboard">
      <section className="dashboard-hero" aria-labelledby="dashboard-title">
        <div className="hero-copy">
          <p className="hero-countdown">
            <CalendarDays size={15} strokeWidth={1.8} aria-hidden="true" />
            {countdownLabel}
          </p>
          <h1 id="dashboard-title">Christmas {selectedYear}</h1>
          <button type="button" className="hero-add" onClick={onAddGift}>
            <Plus size={18} aria-hidden="true" /> Add gift
          </button>
        </div>
      </section>

      <div className="dashboard-summary">
        <section className="dashboard-panel budget-panel" aria-labelledby="budget-overview">
          <div className="panel-heading">
            <h2 id="budget-overview">Budget overview</h2>
            <span className={`budget-balance ${remainingCents < 0 ? "over-budget" : ""}`}>
              {remainingCents >= 0
                ? `${formatMoney(remainingCents, settings.currencySymbol)} left`
                : `${formatMoney(Math.abs(remainingCents), settings.currencySymbol)} over`}
            </span>
          </div>
          <p className="budget-figure">
            <strong>{formatMoney(committedCents, settings.currencySymbol)}</strong>
            <span> of {formatMoney(settings.totalBudgetCents, settings.currencySymbol)} budget</span>
          </p>
          <div className="budget-track" aria-hidden="true">
            <div className={progressBarColor(ratio)} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
          </div>
          <div className="budget-details">
            <span>{settings.totalBudgetCents > 0 ? `${pct}% of budget used` : "No budget set"}</span>
            <span>{formatMoney(plannedCents, settings.currencySymbol)} in ideas</span>
          </div>
        </section>

        <section className="dashboard-panel progress-panel" aria-labelledby="gift-progress">
          <div className="panel-heading">
            <h2 id="gift-progress">Gift progress</h2>
            <button type="button" className="text-action" onClick={() => onJumpToGifts("all", "all")}>
              View gifts <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
          {gifts.length > 0 && (
            <p className="progress-caption">{counts.wrapped} of {gifts.length} wrapped</p>
          )}
          <div className="status-grid">
            {STATUS_ORDER.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => onJumpToGifts(status, "all")}
                className="status-tile"
                data-status={status}
              >
                <div className="status-tile-top">
                  <strong>{counts[status]}</strong>
                  <StatusIcon status={status} className="status-tile-icon" />
                </div>
                <span>{STATUS_LABELS[status]}</span>
              </button>
            ))}
          </div>
        </section>
      </div>

      {unvotedCount > 0 && (
        <button
          type="button"
          onClick={() => onJumpToGifts("needs_vote", "all")}
          className="vote-notice"
        >
          <Vote size={18} strokeWidth={1.75} aria-hidden="true" />
          <span>{unvotedCount} idea{unvotedCount === 1 ? "" : "s"} to vote on</span>
          <ChevronRight size={17} strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}

      {/* Recipients List */}
      <section className="recipient-section" aria-labelledby="recipient-overview">
        <div className="panel-heading">
          <h2 id="recipient-overview">Recipients</h2>
          {recipients.length > 0 && (
            <button type="button" className="text-action" onClick={onGoToSetup}>
              Manage <ArrowRight size={15} aria-hidden="true" />
            </button>
          )}
        </div>
        {recipients.length === 0 ? (
          <div className="dashboard-panel recipient-empty">
            <div className="empty-icon"><Users size={22} strokeWidth={1.7} /></div>
            <div>
              <h3>Who are you shopping for?</h3>
              <p>Add recipients to group gifts and track a budget for each person.</p>
            </div>
            <button
              type="button"
              onClick={onGoToSetup}
              className="tracker-add"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2} />
              <span>Set up recipients</span>
            </button>
          </div>
        ) : (
          <div className="recipient-grid">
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
                  className="dashboard-panel recipient-card"
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onJumpToGifts("all", r.id)}
                      className="recipient-link"
                    >
                      <div className="recipient-avatar" data-group={r.groupLabel}>
                        {computeInitials(r.name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-semibold wrap-anywhere">
                            {r.name}
                          </span>
                          <span className="recipient-group">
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
                      className="tracker-icon-button shrink-0"
                    >
                      <Plus className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap justify-between gap-x-2 text-xs tabular-nums">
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
