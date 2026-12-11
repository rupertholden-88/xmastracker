"use client";

import {
  Clock,
  ExternalLink,
  FileText,
  Gift as GiftIcon,
  Link2,
  MapPin,
  RefreshCw,
  Search,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Vote,
} from "lucide-react";
import { useState } from "react";
import {
  extractDomain,
  formatMoney,
  giftIsAgreedIdea,
  giftNeedsMemberVote,
  STATUS_LABELS,
  STATUS_ORDER,
  type Gift,
  type GiftStatus,
  type Member,
  type Recipient,
  type VoteValue,
} from "@/lib/types";
import { statusChipClasses, StatusIcon } from "./status-helpers";

export function GiftsTab({
  gifts,
  recipients,
  members,
  activeMember,
  currencySymbol,
  statusFilter,
  recipientFilter,
  onChangeStatusFilter,
  onChangeRecipientFilter,
  onEditGift,
  onCycleStatus,
  onToggleNeedsVote,
  onCastVote,
}: {
  gifts: Gift[];
  recipients: Recipient[];
  members: Member[];
  activeMember: Member | null;
  currencySymbol: string;
  statusFilter: string;
  recipientFilter: string;
  onChangeStatusFilter: (filter: string) => void;
  onChangeRecipientFilter: (recipientId: string) => void;
  onEditGift: (gift: Gift) => void;
  onCycleStatus: (gift: Gift) => void;
  onToggleNeedsVote: (gift: Gift, needsVote: boolean) => void;
  onCastVote: (gift: Gift, vote: VoteValue | null) => void;
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const recipientMap = new Map(recipients.map((r) => [r.id, r]));
  const memberMap = new Map(members.map((m) => [m.id, m]));

  const needsVoteCount = gifts.filter((g) =>
    giftNeedsMemberVote(g, activeMember?.id || null)
  ).length;

  const q = searchQuery.trim().toLowerCase();
  const filtered = gifts.filter((g) => {
    if (statusFilter === "needs_vote") {
      if (!giftNeedsMemberVote(g, activeMember?.id || null)) return false;
    } else if (statusFilter === "agreed") {
      if (!giftIsAgreedIdea(g, members)) return false;
    } else if (statusFilter !== "all" && g.status !== statusFilter) {
      return false;
    }
    if (recipientFilter !== "all" && g.recipientId !== recipientFilter) {
      return false;
    }
    if (q) {
      const rName = recipientMap.get(g.recipientId)?.name || "";
      const hay = `${g.title} ${g.store} ${g.url} ${g.notes} ${g.hidingSpot} ${rName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const filterChips: Array<{ id: string; label: string; icon: React.ReactNode }> = [
    { id: "all", label: "All", icon: null },
    {
      id: "needs_vote",
      label: `Needs vote${needsVoteCount > 0 ? ` (${needsVoteCount})` : ""}`,
      icon: <Vote className="w-3.5 h-3.5" strokeWidth={1.75} />,
    },
    {
      id: "agreed",
      label: "Agreed",
      icon: <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />,
    },
    ...STATUS_ORDER.map((s) => ({
      id: s,
      label: STATUS_LABELS[s],
      icon: <StatusIcon status={s} className="w-3.5 h-3.5" />,
    })),
  ];

  return (
    <div className="p-4 pb-28 space-y-3">
      <div className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.75}
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search gift, store, link..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--card)] border border-[var(--border)] text-base sm:text-sm"
          />
        </div>
        <select
          value={recipientFilter}
          onChange={(e) => onChangeRecipientFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs font-medium shrink-0"
        >
          <option value="all">Everyone</option>
          {recipients.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {filterChips.map((chip) => {
          const active = statusFilter === chip.id;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => onChangeStatusFilter(chip.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition ${
                active
                  ? "bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]"
                  : "bg-[var(--card)] text-[var(--fg)] border-[var(--border)]"
              }`}
            >
              {chip.icon}
              <span>{chip.label}</span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-8 text-center space-y-2">
          <div className="w-10 h-10 mx-auto rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--muted)]">
            <GiftIcon className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <div className="text-sm font-semibold">No matching gifts</div>
          <p className="text-xs text-[var(--muted)]">
            Try clearing filters or tap + to add a present or idea link.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((g) => {
            const recipient = recipientMap.get(g.recipientId);
            const updater = g.updatedByMemberId
              ? memberMap.get(g.updatedByMemberId)
              : null;
            const domain = g.url ? extractDomain(g.url) : "";
            const myVote = activeMember ? g.votes[activeMember.id] : undefined;
            const everyoneLiked =
              members.length > 0 &&
              members.every((m) => g.votes[m.id] === "like");
            const anyoneDisliked = members.some(
              (m) => g.votes[m.id] === "dislike"
            );

            return (
              <article
                key={g.id}
                className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--surface)] border border-[var(--border)]">
                        {recipient?.name || "Recipient"}
                      </span>
                      {g.store && (
                        <span className="text-xs text-[var(--muted)]">
                          {g.store}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-semibold mt-1 leading-snug">
                      {g.title}
                    </h3>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold tabular-nums">
                      {formatMoney(g.priceCents, currencySymbol)}
                    </div>
                    <button
                      type="button"
                      onClick={() => onEditGift(g)}
                      className="text-xs text-[var(--link)] font-medium mt-0.5"
                    >
                      Edit
                    </button>
                  </div>
                </div>

                {g.url && (
                  <a
                    href={g.url.startsWith("http") ? g.url : `https://${g.url}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-medium text-[var(--link)] max-w-full"
                  >
                    <Link2 className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                    <span className="truncate">{domain || g.url}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                  </a>
                )}

                {/* Opt-in voting block: ONLY for ideas with needsVote === true */}
                {g.status === "idea" && g.needsVote && (
                  <div className="rounded-xl bg-[var(--surface)] border border-[var(--border)] p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {members.map((m) => {
                          const v = g.votes[m.id];
                          if (v === "like") {
                            return (
                              <span
                                key={m.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--card)] border border-[var(--success)] text-[var(--success)] text-xs font-medium"
                              >
                                {m.initials}
                                <ThumbsUp className="w-3 h-3" strokeWidth={1.75} />
                              </span>
                            );
                          }
                          if (v === "dislike") {
                            return (
                              <span
                                key={m.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--card)] border border-[var(--danger)] text-[var(--danger)] text-xs font-medium"
                              >
                                {m.initials}
                                <ThumbsDown className="w-3 h-3" strokeWidth={1.75} />
                              </span>
                            );
                          }
                          return (
                            <span
                              key={m.id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--card)] border border-[var(--border)] text-[var(--muted)] text-xs"
                            >
                              {m.initials}
                              <Clock className="w-3 h-3" strokeWidth={1.75} />
                            </span>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-2">
                        {everyoneLiked ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--success)]">
                            <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
                            Both agreed
                          </span>
                        ) : anyoneDisliked ? (
                          <span className="text-xs font-semibold text-[var(--danger)]">
                            Not keen
                          </span>
                        ) : (
                          <span className="text-xs font-medium text-[var(--warning)]">
                            Awaiting vote
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => onToggleNeedsVote(g, false)}
                          className="text-xs text-[var(--muted)] underline"
                        >
                          Skip vote
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onCastVote(g, myVote === "like" ? null : "like")
                        }
                        className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold border transition flex items-center justify-center gap-1.5 ${
                          myVote === "like"
                            ? "bg-[var(--success)] text-white border-[var(--success)]"
                            : "bg-[var(--card)] border-[var(--border)] text-[var(--fg)]"
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>{myVote === "like" ? "Liked" : "Like it"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onCastVote(g, myVote === "dislike" ? null : "dislike")
                        }
                        className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold border transition flex items-center justify-center gap-1.5 ${
                          myVote === "dislike"
                            ? "bg-[var(--danger)] text-white border-[var(--danger)]"
                            : "bg-[var(--card)] border-[var(--border)] text-[var(--fg)]"
                        }`}
                      >
                        <ThumbsDown className="w-3.5 h-3.5" strokeWidth={1.75} />
                        <span>{myVote === "dislike" ? "Passed" : "Pass"}</span>
                      </button>
                    </div>
                  </div>
                )}

                {(g.hidingSpot || g.notes) && (
                  <div className="text-xs text-[var(--muted)] bg-[var(--surface)] rounded-xl px-2.5 py-2 space-y-1">
                    {g.hidingSpot && (
                      <div className="flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0" strokeWidth={1.75} />
                        <span>
                          <strong className="text-[var(--fg)]">Stash:</strong>{" "}
                          {g.hidingSpot}
                        </span>
                      </div>
                    )}
                    {g.notes && (
                      <div className="flex items-start gap-1.5">
                        <FileText className="w-3.5 h-3.5 mt-0.5 shrink-0" strokeWidth={1.75} />
                        <span>{g.notes}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                    {updater && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-full bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--fg)] flex items-center justify-center">
                          {updater.initials}
                        </span>
                        <span>By {updater.name}</span>
                      </span>
                    )}
                    {g.status === "idea" && !g.needsVote && (
                      <button
                        type="button"
                        onClick={() => onToggleNeedsVote(g, true)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--fg)]"
                      >
                        <Vote className="w-3 h-3" strokeWidth={1.75} />
                        <span>Ask partner</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onCycleStatus(g)}
                    title="Tap to advance status"
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 active:scale-95 transition ${statusChipClasses(
                      g.status
                    )}`}
                  >
                    <StatusIcon status={g.status} className="w-3.5 h-3.5" />
                    <span>{STATUS_LABELS[g.status]}</span>
                    <RefreshCw className="w-3 h-3 opacity-70" strokeWidth={1.75} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
