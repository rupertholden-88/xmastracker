"use client";

import { ChevronDown, Link2, Loader2, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fetchLinkPreviewAction } from "@/app/actions";
import type { LinkPreviewResult } from "@/lib/link-preview";
import {
  amazonUkPriceHistoryUrl,
  extractDomain,
  formatStoreFromDomain,
  parseProductUrl,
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
  onSetUpRecipients,
  onSave,
  onDelete,
}: {
  gift: Gift | null;
  recipients: Recipient[];
  defaultRecipientId: string | null;
  currencySymbol: string;
  onClose: () => void;
  onSetUpRecipients: () => void;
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
  const [previewPending, setPreviewPending] = useState(false);
  const [previewMessage, setPreviewMessage] = useState("");
  const [trackedPrice, setTrackedPrice] = useState<LinkPreviewResult["trackedPrice"]>();
  const [resolvedHistoryUrl, setResolvedHistoryUrl] = useState("");
  const differenceFromAverage = trackedPrice?.average && Number(trackedPrice.average) > 0
    ? Math.round((Number(trackedPrice.amount) / Number(trackedPrice.average) - 1) * 100)
    : undefined;
  const productLink = parseProductUrl(url);
  const historyUrl = resolvedHistoryUrl || amazonUkPriceHistoryUrl(productLink);
  const linkedStore = formatStoreFromDomain(extractDomain(url));
  const previewRequest = useRef(0);
  const lastPreviewUrl = useRef(parseProductUrl(gift?.url || "")?.href || "");
  const [saving, setSaving] = useState(false);

  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    dialog?.querySelector<HTMLElement>("#gift-sheet-title")?.focus({ preventScroll: true });
    return () => dialog?.close();
  }, []);

  function handleUrlChange(nextUrl: string) {
    setUrl(nextUrl);
    previewRequest.current += 1;
    lastPreviewUrl.current = "";
    setPreviewPending(false);
    setPreviewMessage("");
    setTrackedPrice(undefined);
    setResolvedHistoryUrl("");
  }

  async function handleFetchPreview(rawUrl: string, retry = false) {
    const candidate = parseProductUrl(rawUrl);
    if (!candidate) {
      if (rawUrl.trim()) setPreviewMessage("Enter a complete product link.");
      return;
    }
    if (lastPreviewUrl.current === candidate.href && !retry) return;
    if (lastPreviewUrl.current === candidate.href && previewPending) return;

    const request = ++previewRequest.current;
    lastPreviewUrl.current = candidate.href;
    setUrl(candidate.href);
    setPreviewPending(true);
    setPreviewMessage("");
    setTrackedPrice(undefined);
    setResolvedHistoryUrl("");
    try {
      const info = await fetchLinkPreviewAction(candidate.href);
      if (request !== previewRequest.current) return;

      const currency = currencySymbol === "£" ? "GBP" : currencySymbol === "€" ? "EUR" :
        currencySymbol === "$" ? "USD" : "";
      const priceMatches = !info.priceCurrency || !currency || info.priceCurrency === currency;
      const estimate = info.trackedPrice;
      const canUseEstimate = currency === "GBP" && estimate;
      const price = (priceMatches ? info.price : "") || (canUseEstimate && estimate.recent ? estimate.amount : "");
      setTrackedPrice(estimate);
      setResolvedHistoryUrl(info.historyUrl || "");
      if (info.title) setTitle((current) => current.trim() ? current : info.title);
      if (info.store) setStore((current) => current.trim() ? current : info.store);
      if (price) setPriceStr((current) => current.trim() ? current : price);

      if (estimate) {
        setPreviewMessage(estimate.recent && currency === "GBP"
          ? "Price from CamelCamelCamel. Check Amazon before buying."
          : "CamelCamelCamel has a recorded price. Check Amazon for today’s price.");
      } else if (info.historyIssue === "request-failed") {
        setPreviewMessage("Amazon’s price was unavailable and the tracker couldn’t load CamelCamelCamel. Open price history to check it directly.");
      } else if (info.historyIssue === "page-unreadable") {
        setPreviewMessage("The tracker couldn’t read the CamelCamelCamel page. Open price history to check it directly.");
      } else if (info.historyIssue === "no-price") {
        setPreviewMessage("CamelCamelCamel returned the item without a dated new price. Open the listing to check the price.");
      } else if (!price && !info.price && (info.store === "Amazon" || linkedStore === "Amazon")) {
        setPreviewMessage(info.source === "link"
          ? "Suggested name from the link. Open Amazon to confirm it and enter the price."
          : "Amazon’s price couldn’t be imported. Open the listing to check it and enter the price.");
      } else if (info.source === "link") {
        setPreviewMessage(price
          ? "Suggested name from the link. Check it against the product page."
          : "Suggested name from the link. Check it against the product page and enter the price.");
      } else if (!info.title && !price) {
        setPreviewMessage("The retailer didn’t provide details. The link is ready to save. You can add the name and price yourself.");
      } else if (!priceMatches && info.price) {
        setPreviewMessage(`The retailer lists the price in ${info.priceCurrency}. Enter an amount in ${currency}.`);
      } else if (!info.title || !price) {
        setPreviewMessage(info.title ? "Couldn’t import the price. You can enter it manually." : "Couldn’t import the product name.");
      } else {
        setPreviewMessage("Product details found.");
      }
    } catch {
      if (request === previewRequest.current) {
        setPreviewMessage("Couldn’t import details right now. The link is ready to save.");
      }
    } finally {
      if (request === previewRequest.current) setPreviewPending(false);
    }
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
    <dialog
      ref={dialogRef}
      aria-labelledby="gift-sheet-title"
      className="gift-sheet"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="gift-sheet-panel">
        <div className="gift-sheet-heading">
          <h2 id="gift-sheet-title" className="settings-heading" tabIndex={-1}>
            {gift ? "Edit gift" : "Add gift"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="tracker-icon-button"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="gift-form">
          <div className="gift-form-fields">
            {recipients.length === 0 && (
              <div className="rounded-xl bg-[var(--idea-surface)] text-[var(--idea-text)] p-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <p>Add a recipient before saving a gift.</p>
                <button type="button" className="font-semibold underline" onClick={onSetUpRecipients}>
                  Set up recipients
                </button>
              </div>
            )}
            <div>
              <label htmlFor="gift-title" className="gift-field-label">
                Gift name
              </label>
              <input
                type="text"
                id="gift-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Botanical LEGO set"
                className="gift-field w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="gift-recipient" className="gift-field-label">
                  Recipient
                </label>
                <select
                  id="gift-recipient"
                  value={recipientId}
                  onChange={(e) => setRecipientId(e.target.value)}
                  className="gift-field w-full"
                >
                  {recipients.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="gift-price" className="gift-field-label">
                  Price ({currencySymbol})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  id="gift-price"
                  value={priceStr}
                  onChange={(e) => setPriceStr(e.target.value)}
                  placeholder="0.00"
                  className="gift-field w-full tabular-nums"
                />
              </div>
            </div>

            <div>
              <p id="gift-status-label" className="gift-field-label">
                Status
              </p>
              <div role="group" aria-labelledby="gift-status-label" className="gift-stage-picker">
                {STATUS_ORDER.map((s) => {
                  const active = status === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStatus(s)}
                      aria-pressed={active}
                      className="gift-stage-option"
                      data-status={s}
                    >
                      <StatusIcon status={s} className="w-4 h-4" />
                      <span>{STATUS_LABELS[s]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {status === "idea" && (
              <button
                type="button"
                role="switch"
                aria-checked={needsVote}
                onClick={() => setNeedsVote((value) => !value)}
                className="gift-vote-switch"
              >
                <span>Ask partner to vote</span>
                <span className="gift-switch-track" aria-hidden="true"><span /></span>
              </button>
            )}

            <div className="gift-link-block">
              <label htmlFor="gift-url" className="flex items-center gap-1.5 text-xs font-semibold">
                <Link2 className="w-3.5 h-3.5 text-[var(--primary)]" strokeWidth={1.75} />
                <span>Product link</span>
                <span className="gift-optional">Optional</span>
              </label>
              <div className="flex gap-2">
                <input
                  id="gift-url"
                  type="url"
                  value={url}
                  onChange={(e) => handleUrlChange(e.target.value)}
                  onBlur={(e) => void handleFetchPreview(e.currentTarget.value)}
                  onPaste={(e) => {
                    const pasted = e.clipboardData.getData("text/plain").trim();
                    const links = pasted.match(/https?:\/\/[^\s]+/gi);
                    const candidate = parseProductUrl(pasted) ||
                      (links?.length === 1 ? parseProductUrl(links[0]) : null);
                    if (!candidate) return;
                    e.preventDefault();
                    void handleFetchPreview(candidate.href);
                  }}
                  placeholder="https://..."
                  className="gift-field flex-1 min-w-0"
                />
                <button
                  type="button"
                  disabled={!url.trim() || previewPending}
                  onClick={() => void handleFetchPreview(url, true)}
                  className="gift-import"
                >
                  {previewPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={1.75} />
                  ) : null}
                  <span>{previewPending ? "Fetching" : "Fetch info"}</span>
                </button>
              </div>
              <div role="status">
                {previewMessage && <p className="text-xs leading-relaxed text-[var(--muted)]">{previewMessage}</p>}
                {trackedPrice && (
                  <p className="text-xs leading-relaxed text-[var(--muted)]">
                    £{trackedPrice.amount} · {trackedPrice.seller} · {trackedPrice.checkedOn} ·{" "}
                    <a href={trackedPrice.url} target="_blank" rel="noopener noreferrer" className="underline">
                      Price history
                    </a>
                  </p>
                )}
                {trackedPrice && (trackedPrice.average || trackedPrice.lowest) && (
                  <p className="text-xs leading-relaxed text-[var(--muted)]">
                    {differenceFromAverage === 0 && `Around the tracked average (£${trackedPrice.average}). `}
                    {differenceFromAverage !== undefined && differenceFromAverage !== 0 &&
                      `${Math.abs(differenceFromAverage)}% ${differenceFromAverage < 0 ? "below" : "above"} the tracked average (£${trackedPrice.average}). `}
                    {trackedPrice.lowest && `Lowest tracked price £${trackedPrice.lowest}.`}
                  </p>
                )}
              </div>
              {trackedPrice && !trackedPrice.recent && currencySymbol === "£" && !priceStr.trim() && (
                <button type="button" className="gift-import" onClick={() => setPriceStr(trackedPrice.amount)}>
                  Use £{trackedPrice.amount} as estimate
                </button>
              )}
              {historyUrl && !trackedPrice && !previewPending && (
                <a href={historyUrl} target="_blank" rel="noopener noreferrer" className="text-xs underline">
                  Open price history
                </a>
              )}
              {productLink && !previewPending && !priceStr.trim() && (
                <a
                  href={productLink.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs underline"
                >
                  {linkedStore === "Amazon" ? "Open Amazon listing" : "Open product listing"}
                </a>
              )}
            </div>

            <details className="gift-details" open={Boolean(gift?.store || gift?.hidingSpot || gift?.notes)}>
              <summary>
                <span>Store, hiding spot and notes</span>
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <div className="gift-details-fields">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="gift-store" className="gift-field-label">
                      Store
                    </label>
                    <input
                      type="text"
                      id="gift-store"
                      value={store}
                      onChange={(e) => setStore(e.target.value)}
                      placeholder="Argos, John Lewis..."
                      className="gift-field w-full"
                    />
                  </div>
                  <div>
                    <label htmlFor="gift-hiding-spot" className="gift-field-label">
                      Hiding spot
                    </label>
                    <input
                      type="text"
                      id="gift-hiding-spot"
                      value={hidingSpot}
                      onChange={(e) => setHidingSpot(e.target.value)}
                      placeholder="Top wardrobe..."
                      className="gift-field w-full"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="gift-notes" className="gift-field-label">
                    Notes
                  </label>
                  <input
                    type="text"
                    id="gift-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Size, colour, wrapping notes..."
                    className="gift-field w-full"
                  />
                </div>
              </div>
            </details>
          </div>

          <div className="gift-sheet-footer">
            {gift && onDelete && (
              <button
                type="button"
                disabled={saving}
                onClick={() => onDelete(gift.id)}
                className="gift-delete"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Delete</span>
              </button>
            )}
            <button
              type="submit"
              disabled={saving || recipients.length === 0 || (!title.trim() && !url.trim())}
              className="tracker-add flex-1 disabled:opacity-50"
            >
              {saving ? "Saving..." : gift ? "Save changes" : "Save gift"}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
