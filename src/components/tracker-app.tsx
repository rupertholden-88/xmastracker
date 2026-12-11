"use client";

import {
  ArrowLeftRight,
  Gift as GiftIcon,
  Home,
  Lock,
  Plus,
  TreePine,
  Wallet,
  WifiOff,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import {
  castVoteAction,
  deleteGiftAction,
  lockHouseholdAction,
  switchMemberAction,
  toggleGiftNeedsVoteAction,
  updateGiftStatusAction,
  upsertGiftAction,
} from "@/app/actions";
import {
  giftNeedsMemberVote,
  STATUS_LABELS,
  STATUS_ORDER,
  type Gift,
  type TrackerSnapshot,
  type VoteValue,
} from "@/lib/types";
import { BudgetsTab } from "./budgets-tab";
import { GiftSheet, type GiftFormPayload } from "./gift-sheet";
import { GiftsTab } from "./gifts-tab";
import { HomeTab } from "./home-tab";

type TabId = "home" | "gifts" | "budgets";

function getCountdownBadge(selectedYear: number, activeYear: number): string {
  if (selectedYear !== activeYear) {
    return `${selectedYear} archive`;
  }
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const xmasUtc = Date.UTC(selectedYear, 11, 25);
  const diffDays = Math.round((xmasUtc - todayUtc) / 86_400_000);
  if (diffDays === 0) return "Xmas Day";
  if (diffDays > 0) return `${diffDays}d left`;
  return "Wrapped up";
}

export function TrackerApp({
  initialSnapshot,
  initialMemberId,
  selectedYear,
  securityWarnings,
}: {
  initialSnapshot: TrackerSnapshot;
  initialMemberId: string | null;
  selectedYear: number;
  securityWarnings: string[];
}) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState<TrackerSnapshot>(initialSnapshot);
  const [activeMemberId, setActiveMemberId] = useState<string | null>(
    initialMemberId && initialSnapshot.members.some((m) => m.id === initialMemberId)
      ? initialMemberId
      : initialSnapshot.members[0]?.id || null
  );
  const [activeTab, setActiveTab] = useState<TabId>("home");
  const [statusFilter, setStatusFilter] = useState("all");
  const [recipientFilter, setRecipientFilter] = useState("all");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingGift, setEditingGift] = useState<Gift | null>(null);
  const [sheetDefaultRecipient, setSheetDefaultRecipient] = useState<string | null>(
    null
  );
  const [isOnline, setIsOnline] = useState(true);
  const [toast, setToast] = useState<{
    message: string;
    undo?: () => void;
  } | null>(null);
  const [, startTransition] = useTransition();

  useEffect(() => {
    setSnapshot(initialSnapshot);
    if (
      !activeMemberId ||
      !initialSnapshot.members.some((m) => m.id === activeMemberId)
    ) {
      setActiveMemberId(initialSnapshot.members[0]?.id || null);
    }
  }, [initialSnapshot, activeMemberId]);

  // Sync across phones whenever the PWA returns to foreground
  useEffect(() => {
    function handleVisibility() {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    }
    function handleOnline() {
      setIsOnline(true);
      router.refresh();
    }
    function handleOffline() {
      setIsOnline(false);
    }
    setIsOnline(navigator.onLine);
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [router]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  const activeMember =
    snapshot.members.find((m) => m.id === activeMemberId) ||
    snapshot.members[0] ||
    null;

  const unvotedCount = snapshot.gifts.filter((g) =>
    giftNeedsMemberVote(g, activeMember?.id || null)
  ).length;

  function showToast(message: string, undo?: () => void) {
    setToast({ message, undo });
  }

  function handleSwitchMember() {
    if (snapshot.members.length < 2 || !activeMember) return;
    const idx = snapshot.members.findIndex((m) => m.id === activeMember.id);
    const next = snapshot.members[(idx + 1) % snapshot.members.length];
    setActiveMemberId(next.id);
    showToast(`Viewing as ${next.name}`);
    startTransition(async () => {
      await switchMemberAction(next.id);
    });
  }

  function handleCycleStatus(gift: Gift) {
    const prevStatus = gift.status;
    const idx = STATUS_ORDER.indexOf(prevStatus);
    const nextStatus = STATUS_ORDER[(idx + 1) % STATUS_ORDER.length];

    setSnapshot((prev) => ({
      ...prev,
      gifts: prev.gifts.map((g) =>
        g.id === gift.id
          ? {
              ...g,
              status: nextStatus,
              needsVote: nextStatus === "idea" ? g.needsVote : false,
              updatedByMemberId: activeMember?.id || g.updatedByMemberId,
            }
          : g
      ),
    }));

    showToast(`${gift.title} → ${STATUS_LABELS[nextStatus]}`, () => {
      setSnapshot((prev) => ({
        ...prev,
        gifts: prev.gifts.map((g) =>
          g.id === gift.id
            ? { ...g, status: prevStatus, needsVote: gift.needsVote }
            : g
        ),
      }));
      startTransition(async () => {
        await updateGiftStatusAction(gift.id, prevStatus);
      });
    });

    startTransition(async () => {
      await updateGiftStatusAction(gift.id, nextStatus);
    });
  }

  function handleToggleNeedsVote(gift: Gift, needsVote: boolean) {
    setSnapshot((prev) => ({
      ...prev,
      gifts: prev.gifts.map((g) => {
        if (g.id !== gift.id) return g;
        const nextVotes = { ...g.votes };
        if (needsVote && activeMember && !nextVotes[activeMember.id]) {
          nextVotes[activeMember.id] = "like";
        }
        return { ...g, needsVote, votes: nextVotes };
      }),
    }));
    showToast(needsVote ? "Asked partner to vote" : "Turned off voting");
    startTransition(async () => {
      await toggleGiftNeedsVoteAction(gift.id, needsVote);
    });
  }

  function handleCastVote(gift: Gift, vote: VoteValue | null) {
    if (!activeMember) return;
    setSnapshot((prev) => ({
      ...prev,
      gifts: prev.gifts.map((g) => {
        if (g.id !== gift.id) return g;
        const nextVotes = { ...g.votes };
        if (vote) nextVotes[activeMember.id] = vote;
        else delete nextVotes[activeMember.id];
        return { ...g, votes: nextVotes };
      }),
    }));
    showToast(
      vote === "like"
        ? `Liked "${gift.title}"`
        : vote === "dislike"
          ? `Passed on "${gift.title}"`
          : "Cleared your vote"
    );
    startTransition(async () => {
      await castVoteAction(gift.id, vote);
    });
  }

  async function handleSaveGift(payload: GiftFormPayload) {
    await upsertGiftAction({
      ...payload,
      year: selectedYear,
    });
    setSheetOpen(false);
    setEditingGift(null);
    setSheetDefaultRecipient(null);
    showToast(payload.id ? "Saved changes" : "Saved present");
    router.refresh();
  }

  async function handleDeleteGift(giftId: string) {
    setSnapshot((prev) => ({
      ...prev,
      gifts: prev.gifts.filter((g) => g.id !== giftId),
    }));
    setSheetOpen(false);
    setEditingGift(null);
    showToast("Removed present");
    await deleteGiftAction(giftId);
    router.refresh();
  }

  function openNewSheet(recipientId: string | null = null) {
    setEditingGift(null);
    setSheetDefaultRecipient(recipientId);
    setSheetOpen(true);
  }

  const isArchiveView = selectedYear !== snapshot.settings.activeYear;
  const countdownLabel = getCountdownBadge(
    selectedYear,
    snapshot.settings.activeYear
  );

  return (
    <div className="min-h-dvh bg-[var(--bg)] flex justify-center">
      <div className="w-full max-w-md min-h-dvh bg-[var(--bg)] relative flex flex-col">
        {/* Sticky Mobile App Header */}
        <header className="sticky top-0 z-20 bg-[var(--card)]/95 backdrop-blur border-b border-[var(--border)] px-4 py-3 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <TreePine
                className="w-4 h-4 text-[var(--primary)] shrink-0"
                strokeWidth={1.75}
              />
              <span className="text-sm font-bold tracking-tight">
                Present Tracker
              </span>
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)]">
                {countdownLabel}
              </span>
            </div>
            <p className="text-xs text-[var(--muted)] mt-0.5 truncate">
              {activeTab === "home"
                ? "Shared Family Overview"
                : activeTab === "gifts"
                  ? `${snapshot.gifts.length} gift${snapshot.gifts.length === 1 ? "" : "s"} tracked`
                  : "Budgets, Recipients & Years"}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeMember && (
              <button
                type="button"
                onClick={handleSwitchMember}
                title="Switch active shopper"
                className="flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full bg-[var(--surface)] border border-[var(--border)] text-xs font-medium"
              >
                <span className="w-5 h-5 rounded-full bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-semibold flex items-center justify-center">
                  {activeMember.initials}
                </span>
                <span>{activeMember.name}</span>
                {snapshot.members.length > 1 && (
                  <ArrowLeftRight
                    className="w-3 h-3 text-[var(--muted)]"
                    strokeWidth={1.75}
                  />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                startTransition(async () => {
                  await lockHouseholdAction();
                })
              }
              title="Lock tracker"
              aria-label="Lock tracker"
              className="w-8 h-8 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--muted)]"
            >
              <Lock className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </header>

        {/* Archive Year Banner (only shown when browsing a past/other year) */}
        {isArchiveView && (
          <div className="bg-[var(--surface)] border-b border-[var(--border)] px-4 py-2 flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--muted)]">
              Viewing <strong className="text-[var(--fg)]">{selectedYear}</strong> list
            </span>
            <button
              type="button"
              onClick={() => router.push("/")}
              className="font-semibold text-[var(--primary)]"
            >
              Back to current →
            </button>
          </div>
        )}

        {/* Offline Banner */}
        {!isOnline && (
          <div className="bg-[var(--card)] border-b border-[var(--warning)] px-4 py-2 flex items-center gap-2 text-xs text-[var(--warning)] font-medium">
            <WifiOff className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
            <span>You are offline — changes require signal to sync.</span>
          </div>
        )}

        {/* Toast */}
        {toast && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-sm bg-[var(--card)] border border-[var(--border-strong)] rounded-xl px-3.5 py-2.5 shadow-lg flex items-center justify-between text-xs">
            <span className="font-medium truncate">{toast.message}</span>
            {toast.undo && (
              <button
                type="button"
                onClick={() => {
                  toast.undo?.();
                  setToast(null);
                }}
                className="font-semibold text-[var(--primary)] ml-3 shrink-0"
              >
                Undo
              </button>
            )}
          </div>
        )}

        {/* Main Content */}
        <main className="flex-1">
          {activeTab === "home" && (
            <HomeTab
              settings={snapshot.settings}
              activeMember={activeMember}
              recipients={snapshot.recipients}
              gifts={snapshot.gifts}
              onJumpToGifts={(status, recipientId) => {
                setStatusFilter(status);
                setRecipientFilter(recipientId);
                setActiveTab("gifts");
              }}
              onQuickAddForRecipient={(recipientId) => openNewSheet(recipientId)}
              onGoToSetup={() => setActiveTab("budgets")}
            />
          )}

          {activeTab === "gifts" && (
            <GiftsTab
              gifts={snapshot.gifts}
              recipients={snapshot.recipients}
              members={snapshot.members}
              activeMember={activeMember}
              currencySymbol={snapshot.settings.currencySymbol}
              statusFilter={statusFilter}
              recipientFilter={recipientFilter}
              onChangeStatusFilter={setStatusFilter}
              onChangeRecipientFilter={setRecipientFilter}
              onEditGift={(gift) => {
                setEditingGift(gift);
                setSheetDefaultRecipient(null);
                setSheetOpen(true);
              }}
              onCycleStatus={handleCycleStatus}
              onToggleNeedsVote={handleToggleNeedsVote}
              onCastVote={handleCastVote}
            />
          )}

          {activeTab === "budgets" && (
            <BudgetsTab
              settings={snapshot.settings}
              selectedYear={selectedYear}
              availableYears={snapshot.availableYears}
              recipients={snapshot.recipients}
              members={snapshot.members}
              storageMode={snapshot.storageMode}
              securityWarnings={securityWarnings}
              onSelectYear={(year) => router.push(`/?year=${year}`)}
              onNotify={(msg) => showToast(msg)}
            />
          )}
        </main>

        {/* Floating Quick-Add FAB */}
        <button
          type="button"
          onClick={() => openNewSheet(null)}
          aria-label="Add present or idea link"
          className="fixed bottom-20 right-4 sm:right-[max(1rem,calc(50%-13rem))] z-30 w-14 h-14 rounded-full bg-[var(--primary)] text-[var(--primary-fg)] shadow-lg flex items-center justify-center active:scale-95 transition"
        >
          <Plus className="w-6 h-6" strokeWidth={2} />
        </button>

        {/* Bottom Tab Bar */}
        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-20 bg-[var(--card)]/95 backdrop-blur border-t border-[var(--border)] px-6 pt-2 safe-pb flex items-center justify-around">
          <button
            type="button"
            onClick={() => setActiveTab("home")}
            className={`flex flex-col items-center gap-1 px-4 py-1 rounded-xl transition ${
              activeTab === "home"
                ? "text-[var(--primary)] font-semibold"
                : "text-[var(--muted)]"
            }`}
          >
            <Home className="w-5 h-5" strokeWidth={1.75} />
            <span className="text-xs">Home</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("gifts")}
            className={`relative flex flex-col items-center gap-1 px-4 py-1 rounded-xl transition ${
              activeTab === "gifts"
                ? "text-[var(--primary)] font-semibold"
                : "text-[var(--muted)]"
            }`}
          >
            <GiftIcon className="w-5 h-5" strokeWidth={1.75} />
            <span className="text-xs">Gifts</span>
            {unvotedCount > 0 && (
              <span className="absolute top-0 right-2 min-w-[16px] h-4 px-1 rounded-full bg-[var(--primary)] text-[var(--primary-fg)] text-xs flex items-center justify-center font-bold">
                {unvotedCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("budgets")}
            className={`flex flex-col items-center gap-1 px-4 py-1 rounded-xl transition ${
              activeTab === "budgets"
                ? "text-[var(--primary)] font-semibold"
                : "text-[var(--muted)]"
            }`}
          >
            <Wallet className="w-5 h-5" strokeWidth={1.75} />
            <span className="text-xs">Budgets</span>
          </button>
        </nav>

        {/* Quick-Add / Edit Bottom Sheet */}
        {sheetOpen && (
          <GiftSheet
            gift={editingGift}
            recipients={snapshot.recipients}
            defaultRecipientId={sheetDefaultRecipient}
            currencySymbol={snapshot.settings.currencySymbol}
            onClose={() => {
              setSheetOpen(false);
              setEditingGift(null);
            }}
            onSave={handleSaveGift}
            onDelete={editingGift ? handleDeleteGift : undefined}
          />
        )}
      </div>
    </div>
  );
}
