"use client";

import {
  ArrowLeftRight,
  Gift as GiftIcon,
  LayoutDashboard,
  Lock,
  Plus,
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
  computeInitials,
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

const tabs = [
  { id: "home", label: "Overview", icon: LayoutDashboard },
  { id: "gifts", label: "Gifts", icon: GiftIcon },
  { id: "budgets", label: "Budgets", icon: Wallet },
] as const;

function getCountdownBadge(selectedYear: number, activeYear: number): string {
  if (selectedYear !== activeYear) {
    return `${selectedYear} archive`;
  }
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const xmasUtc = Date.UTC(selectedYear, 11, 25);
  const diffDays = Math.round((xmasUtc - todayUtc) / 86_400_000);
  if (diffDays === 0) return "Xmas Day";
  if (diffDays > 0) return `${diffDays} day${diffDays === 1 ? "" : "s"} to Christmas`;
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

  function selectTab(tab: TabId) {
    setActiveTab(tab);
    window.scrollTo({ top: 0 });
  }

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
    <div className="tracker-shell">
      <header className="tracker-header">
        <div className="tracker-header-inner">
          <button
            type="button"
            onClick={() => selectTab("home")}
            className="tracker-brand"
          >
            <span className="brand-mark"><GiftIcon size={21} strokeWidth={1.75} aria-hidden="true" /></span>
            <span>Present Tracker</span>
          </button>

          <nav className="tracker-nav" aria-label="Tracker navigation">
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => selectTab(id)}
                aria-current={activeTab === id ? "page" : undefined}
                className="tracker-nav-button"
              >
                <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                <span>{label}</span>
                {id === "gifts" && unvotedCount > 0 && (
                  <span className="nav-count" aria-label={`${unvotedCount} awaiting your vote`}>
                    {unvotedCount}
                  </span>
                )}
              </button>
            ))}
          </nav>

          <div className="header-actions">
            {activeMember && (
              <button
                type="button"
                onClick={handleSwitchMember}
                disabled={snapshot.members.length < 2}
                aria-label={snapshot.members.length > 1
                  ? `Shopping as ${activeMember.name}. Switch shopper`
                  : `Shopping as ${activeMember.name}`}
                className="shopper-button"
              >
                <span className="shopper-avatar">
                  {activeMember.initials || computeInitials(activeMember.name)}
                </span>
                <span className="shopper-name">{activeMember.name}</span>
                {snapshot.members.length > 1 && (
                  <ArrowLeftRight size={13} strokeWidth={1.75} aria-hidden="true" />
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
              className="tracker-icon-button"
            >
              <Lock size={16} strokeWidth={1.75} />
            </button>
            {activeTab !== "home" && (
              <button
                type="button"
                onClick={() => openNewSheet()}
                className="tracker-add tracker-add-desktop"
              >
                <Plus size={18} />
                <span>Add gift</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="tracker-content">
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
          <div role="status" className="fixed top-20 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-2rem)] max-w-sm bg-[var(--card)] border border-[var(--border-strong)] rounded-xl px-3.5 py-2.5 shadow-lg flex items-center justify-between text-xs">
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
        <main className="tracker-main">
          {activeTab === "home" && (
            <HomeTab
              settings={snapshot.settings}
              selectedYear={selectedYear}
              countdownLabel={countdownLabel}
              onAddGift={() => openNewSheet()}
              activeMember={activeMember}
              recipients={snapshot.recipients}
              gifts={snapshot.gifts}
              onJumpToGifts={(status, recipientId) => {
                setStatusFilter(status);
                setRecipientFilter(recipientId);
                selectTab("gifts");
              }}
              onQuickAddForRecipient={(recipientId) => openNewSheet(recipientId)}
              onGoToSetup={() => selectTab("budgets")}
            />
          )}

          {activeTab !== "home" && (
            <div className="page-heading">
              <div>
                <h1>{activeTab === "gifts" ? "Gifts" : "Budgets"}</h1>
                <p>{activeTab === "gifts"
                  ? `${snapshot.gifts.length} gift${snapshot.gifts.length === 1 ? "" : "s"} tracked · ${selectedYear}`
                  : `Household, recipients and seasons · ${selectedYear}`}</p>
              </div>
              {activeTab === "gifts" && (
                <button type="button" onClick={() => openNewSheet()} className="tracker-add tracker-add-mobile">
                  <Plus size={18} aria-hidden="true" />
                  <span>Add gift</span>
                </button>
              )}
            </div>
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
            onSetUpRecipients={() => {
              setSheetOpen(false);
              selectTab("budgets");
            }}
            onSave={handleSaveGift}
            onDelete={editingGift ? handleDeleteGift : undefined}
          />
        )}
      </div>
    </div>
  );
}
