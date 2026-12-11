"use client";

import { Link2, Loader2, Trash2, Vote, X } from "lucide-react";
import { useState, useTransition } from "react";
import { fetchLinkPreviewAction } from "@/app/actions";
import {
  extractDomain,
  formatStoreFromDomain,
  STATUS_LABELS,
  STATUS_ORDER,
  type Gift,
  type GiftStatus,
  type Recipient,
} from "@/lib/types";
import { StatusIcon } from "./status-helpers";

export interface GiftFormPayload {
  id?: string;
  recipientId: string;
  title: string;
  status: GiftStatus;
  priceCents: number;
  store: string;
  url: string;
  notes: string;
  hidingSpot: string;
  needsVote: boolean;
}

export function GiftSheet({
  gift,
  recipients,
  defaultRecipientId,
  currencySymbol,
  onClose,
  onSave,
  onDelete,
}: {
  gift: Gift | null;
  recipients: Recipient[];
  defaultRecipientId: string | null;
  currencySymbol: string;
  onClose: () => void;
  onSave: (payload: GiftFormPayload) => Promise<void>;
  onDelete?: (giftId: string) => Promise<void>;
}) {
  const [url, setUrl] = useState(gift?.url || "");
  const [title, setTitle] = useState(gift?.title || "");
  const [recipientId, setRecipientId] = useState(
    gift?.recipientId || defaultRecipientId || recipients[0]?.id || ""
  );
  const [priceStr, setPriceStr] = useState(
    gift && gift.priceCents > 0 ? (gift.priceCents / 100).toString() : ""
  );
  const [status, setStatus] = useState<GiftStatus>(gift?.status || "idea");
  const [store, setStore] = useState(gift?.store || "");
  const [needsVote, setNeedsVote] = useState<boolean>(gift?.needsVote ?? false);
  const [hidingSpot, setHidingSpot] = useState(gift?.hidingSpot || "");
  const [notes, setNotes] = useState(gift?.notes || "");
  const [previewPending, startPreview] = useTransition();
  const [saving, setSaving] = useState(false);

  function handleUrlChange(nextUrl: string) {
    setUrl(nextUrl);
    const domain = extractDomain(nextUrl);
    if (domain && !store.trim()) {
      setStore(formatStoreFromDomain(domain));
    }
  }

  function handleFetchPreview(targetUrl?: string) {
    const candidate = (targetUrl ?? url).trim();
    if (!candidate) return;
    startPreview(async () => {
      const info = await fetchLinkPreviewAction(candidate);
      if (info.url) setUrl(info.url);
      if (info.title && !title.trim()) setTitle(info.title);
      if (info.store && !store.trim()) setStore(info.store);
      if (info.price && !priceStr.trim()) setPriceStr(info.price);
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!recipientId || saving) return;

    const cleanUrl = url.trim();
    const fallbackDomain = extractDomain(cleanUrl);
    const effectiveStore = store.trim() || formatStoreFromDomain(fallbackDomain);
    const effectiveTitle =
      title.trim() ||
      (effectiveStore ? `Gift idea from ${effectiveStore}` : "");

    if (!effectiveTitle) return;

    const parsedPrice = Number.parseFloat(priceStr);
    const priceCents = Number.isFinite(parsedPrice) && parsedPrice > 0
      ? Math.round(parsedPrice * 100)
      : 0;

    setSaving(true);
    try {
      await onSave({
        id: gift?.id,
        recipientId,
        title: effectiveTitle,
        status,
        priceCents,
        store: effectiveStore,
        url: cleanUrl,
        notes: notes.trim(),
        hidingSpot: hidingSpot.trim(),
        needsVote: status === "idea" ? needsVote : false,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-[var(--card)] border-t sm:border border-[var(--border)] rounded-t-3xl sm:rounded-3xl p-5 space-y-4 max-h-[92dvh] overflow-y-auto safe-pb">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">
            {gift ? "Edit Present" : "Add Present or Idea Link"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full bg-[var(--surface)] flex items-center justify-center"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Link-drop box */}
          <div className="p-3 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold">
              <Link2 className="w-3.5 h-3.5 text-[var(--primary)]" strokeWidth={1.75} />
              <span>Drop a product link (optional)</span>
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={url}
                onChange={(e) => handleUrlChange(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData("text");
                  if (pasted.startsWith("http")) {
                    setTimeout(() => handleFetchPreview(pasted), 30);
                  }
                }}
                placeholder="https://..."
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--card)] border border-[var(--border)] text-base sm:text-sm"
              />
              <button
                type="button"
                disabled={!url.trim() || previewPending}
                onClick={() => handleFetchPreview()}
                className="px-3 py-2 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs font-semibold shrink-0 disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {previewPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
                ) : null}
                <span>{previewPending ? "Fetching" : "Fetch info"}</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--muted)] mb-1">
              Present name
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. LEGO Technic Helicopter"
              className="w-full px-3 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-base sm:text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                For
              </label>
              <select
                value={recipientId}
                onChange={(e) => setRecipientId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-base sm:text-sm font-medium"
              >
                {recipients.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                Price ({currencySymbol})
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                inputMode="decimal"
                value={priceStr}
                onChange={(e) => setPriceStr(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-base sm:text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--muted)] mb-1.5">
              Status
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {STATUS_ORDER.map((s) => {
                const active = status === s;
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatus(s)}
                    className={`py-2 px-1 rounded-xl border text-xs font-medium flex flex-col items-center gap-1 transition ${
                      active
                        ? "bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]"
                        : "bg-[var(--surface)] text-[var(--fg)] border-[var(--border)]"
                    }`}
                  >
                    <StatusIcon status={s} className="w-4 h-4" />
                    <span>{STATUS_LABELS[s]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Opt-in partner vote toggle only for Ideas */}
          {status === "idea" && (
            <button
              type="button"
              onClick={() => setNeedsVote((v) => !v)}
              className={`w-full p-3 rounded-2xl border flex items-center justify-between gap-3 text-left transition ${
                needsVote
                  ? "bg-[var(--surface)] border-[var(--primary)]"
                  : "bg-[var(--surface)] border-[var(--border)]"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Vote
                  className={`w-4 h-4 ${
                    needsVote ? "text-[var(--primary)]" : "text-[var(--muted)]"
                  }`}
                  strokeWidth={1.75}
                />
                <div>
                  <div className="text-xs font-semibold">
                    Ask partner to vote (Like / Pass)
                  </div>
                  <div className="text-xs text-[var(--muted)]">
                    Leave off for quick personal ideas
                  </div>
                </div>
              </div>
              <div
                className={`w-10 h-6 rounded-full p-0.5 transition shrink-0 ${
                  needsVote ? "bg-[var(--primary)]" : "bg-[var(--border-strong)]"
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    needsVote ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </div>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                Store
              </label>
              <input
                type="text"
                value={store}
                onChange={(e) => setStore(e.target.value)}
                placeholder="Argos, John Lewis..."
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--muted)] mb-1">
                Hiding spot
              </label>
              <input
                type="text"
                value={hidingSpot}
                onChange={(e) => setHidingSpot(e.target.value)}
                placeholder="Top wardrobe..."
                className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-base sm:text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--muted)] mb-1">
              Notes
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Size, colour, wrapping notes..."
              className="w-full px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-base sm:text-sm"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            {gift && onDelete && (
              <button
                type="button"
                disabled={saving}
                onClick={() => onDelete(gift.id)}
                className="px-4 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--danger)] text-[var(--danger)] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Delete</span>
              </button>
            )}
            <button
              type="submit"
              disabled={saving || recipients.length === 0 || (!title.trim() && !url.trim())}
              className="flex-1 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-semibold disabled:opacity-50"
            >
              {saving ? "Saving..." : gift ? "Save Changes" : "Save Present"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
