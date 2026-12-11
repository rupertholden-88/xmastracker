"use client";

import {
  CalendarPlus,
  Database,
  ShieldAlert,
  Smartphone,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useState, useTransition } from "react";
import {
  deleteMemberAction,
  deleteRecipientAction,
  rolloverYearAction,
  updateSettingsAction,
  upsertMemberAction,
  upsertRecipientAction,
} from "@/app/actions";
import {
  computeInitials,
  type AppSettings,
  type Member,
  type Recipient,
} from "@/lib/types";

export function BudgetsTab({
  settings,
  selectedYear,
  availableYears,
  recipients,
  members,
  storageMode,
  securityWarnings,
  onSelectYear,
  onNotify,
}: {
  settings: AppSettings;
  selectedYear: number;
  availableYears: number[];
  recipients: Recipient[];
  members: Member[];
  storageMode: "postgres" | "local";
  securityWarnings: string[];
  onSelectYear: (year: number) => void;
  onNotify: (message: string) => void;
}) {
  const [totalBudgetStr, setTotalBudgetStr] = useState(
    (settings.totalBudgetCents / 100).toString()
  );
  const [currency, setCurrency] = useState(settings.currencySymbol);
  const [newRecipientName, setNewRecipientName] = useState("");
  const [newRecipientBudget, setNewRecipientBudget] = useState("60");
  const [newRecipientGroup, setNewRecipientGroup] = useState("Family");
  const [newMemberName, setNewMemberName] = useState("");
  const [isPending, startTransition] = useTransition();

  function saveHouseholdBudget() {
    const parsed = Number.parseFloat(totalBudgetStr);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    startTransition(async () => {
      await updateSettingsAction({
        totalBudgetCents: Math.round(parsed * 100),
        currencySymbol: currency,
      });
      onNotify("Saved household budget");
    });
  }

  function saveRecipientBudget(r: Recipient, rawVal: string) {
    const parsed = Number.parseFloat(rawVal);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    const budgetCents = Math.round(parsed * 100);
    if (budgetCents === r.budgetCents) return;
    startTransition(async () => {
      await upsertRecipientAction({
        id: r.id,
        year: r.year,
        name: r.name,
        groupLabel: r.groupLabel,
        budgetCents,
      });
      onNotify(`Updated ${r.name}'s budget`);
    });
  }

  function handleAddRecipient(e: React.FormEvent) {
    e.preventDefault();
    if (!newRecipientName.trim()) return;
    const parsed = Number.parseFloat(newRecipientBudget);
    const budgetCents =
      Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) : 5000;
    startTransition(async () => {
      await upsertRecipientAction({
        year: selectedYear,
        name: newRecipientName.trim(),
        groupLabel: newRecipientGroup,
        budgetCents,
      });
      setNewRecipientName("");
      onNotify("Added recipient");
    });
  }

  function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!newMemberName.trim()) return;
    startTransition(async () => {
      await upsertMemberAction({ name: newMemberName.trim() });
      setNewMemberName("");
      onNotify("Added household shopper");
    });
  }

  function handleRollover() {
    const nextYear = Math.max(...availableYears, settings.activeYear) + 1;
    startTransition(async () => {
      await rolloverYearAction(selectedYear, nextYear);
      onSelectYear(nextYear);
      onNotify(`Created ${nextYear} list with existing recipients`);
    });
  }

  return (
    <div className="p-4 pb-28 space-y-4">
      {/* Total Budget & Currency */}
      <section className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3">
        <h2 className="text-sm font-semibold">Household Xmas Budget</h2>
        <div className="flex items-center gap-2">
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            aria-label="Currency"
            className="px-3 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-base sm:text-sm font-semibold"
          >
            <option value="£">£</option>
            <option value="$">$</option>
            <option value="€">€</option>
          </select>
          <input
            type="number"
            min="0"
            step="1"
            inputMode="decimal"
            value={totalBudgetStr}
            onChange={(e) => setTotalBudgetStr(e.target.value)}
            className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-base sm:text-sm font-semibold tabular-nums"
          />
          <button
            type="button"
            disabled={isPending}
            onClick={saveHouseholdBudget}
            className="px-4 py-2.5 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-semibold shrink-0 disabled:opacity-50"
          >
            Save
          </button>
        </div>
      </section>

      {/* Recipients & Caps */}
      <section className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Recipients</h2>
          <span className="text-xs text-[var(--muted)]">Edit cap inline</span>
        </div>

        <div className="space-y-2.5">
          {recipients.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between gap-2.5"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span className="w-7 h-7 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold flex items-center justify-center shrink-0">
                  {computeInitials(r.name)}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{r.name}</div>
                  <div className="text-xs text-[var(--muted)]">{r.groupLabel}</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs text-[var(--muted)]">
                  {settings.currencySymbol}
                </span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="decimal"
                  defaultValue={(r.budgetCents / 100).toString()}
                  onBlur={(e) => saveRecipientBudget(r, e.target.value)}
                  className="w-20 px-2.5 py-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold tabular-nums text-right"
                />
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      await deleteRecipientAction(r.id);
                      onNotify(`Removed ${r.name}`);
                    })
                  }
                  aria-label={`Remove ${r.name}`}
                  className="w-8 h-8 rounded-lg bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--danger)]"
                >
                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleAddRecipient}
          className="pt-3 border-t border-[var(--border)] space-y-2"
        >
          <div className="text-xs font-semibold">Add Recipient</div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={newRecipientName}
              onChange={(e) => setNewRecipientName(e.target.value)}
              placeholder="Name"
              required
              className="px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-base sm:text-xs"
            />
            <input
              type="number"
              min="0"
              inputMode="decimal"
              value={newRecipientBudget}
              onChange={(e) => setNewRecipientBudget(e.target.value)}
              placeholder={`Budget (${settings.currencySymbol})`}
              className="px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-base sm:text-xs tabular-nums"
            />
          </div>
          <div className="flex gap-2">
            <select
              value={newRecipientGroup}
              onChange={(e) => setNewRecipientGroup(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-medium"
            >
              <option value="Kids">Kids</option>
              <option value="Family">Family</option>
              <option value="Friends">Friends</option>
            </select>
            <button
              type="submit"
              disabled={isPending || !newRecipientName.trim()}
              className="px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-semibold disabled:opacity-50"
            >
              Add
            </button>
          </div>
        </form>
      </section>

      {/* Household Shoppers */}
      <section className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3">
        <h2 className="text-sm font-semibold">Household Shoppers</h2>
        <div className="flex flex-wrap gap-2">
          {members.map((m) => (
            <div
              key={m.id}
              className="inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full bg-[var(--surface)] border border-[var(--border)] text-xs font-medium"
            >
              <span className="w-5 h-5 rounded-full bg-[var(--card)] text-xs font-bold flex items-center justify-center">
                {m.initials}
              </span>
              <span>{m.name}</span>
              {members.length > 1 && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    startTransition(async () => {
                      await deleteMemberAction(m.id);
                      onNotify(`Removed ${m.name}`);
                    })
                  }
                  aria-label={`Remove ${m.name}`}
                  className="text-[var(--muted)] hover:text-[var(--danger)]"
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>

        <form onSubmit={handleAddMember} className="flex gap-2">
          <input
            type="text"
            value={newMemberName}
            onChange={(e) => setNewMemberName(e.target.value)}
            placeholder="Add shopper name..."
            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-base sm:text-xs"
          />
          <button
            type="submit"
            disabled={isPending || !newMemberName.trim()}
            className="px-3.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <UserPlus className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Add</span>
          </button>
        </form>
      </section>

      {/* Organise by Year */}
      <section className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3">
        <div>
          <h2 className="text-sm font-semibold">Organise by Year</h2>
          <p className="text-xs text-[var(--muted)] mt-0.5">
            Switch between past and future Christmases or roll your recipients into a new year.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {availableYears.map((y) => {
            const isSelected = y === selectedYear;
            const isCurrent = y === settings.activeYear;
            return (
              <button
                key={y}
                type="button"
                onClick={() => onSelectYear(y)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                  isSelected
                    ? "bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]"
                    : "bg-[var(--surface)] text-[var(--fg)] border-[var(--border)]"
                }`}
              >
                {y}
                {isCurrent ? " • Current" : ""}
              </button>
            );
          })}
        </div>

        {selectedYear !== settings.activeYear && (
          <button
            type="button"
            disabled={isPending}
            onClick={() =>
              startTransition(async () => {
                await updateSettingsAction({ activeYear: selectedYear });
                onSelectYear(selectedYear);
                onNotify(`Set ${selectedYear} as the default active year`);
              })
            }
            className="w-full py-2 px-3 rounded-xl bg-[var(--surface)] border border-[var(--primary)] text-[var(--primary)] text-xs font-semibold"
          >
            Set {selectedYear} as default active year
          </button>
        )}

        <button
          type="button"
          disabled={isPending}
          onClick={handleRollover}
          className="w-full py-2.5 px-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold inline-flex items-center justify-center gap-2"
        >
          <CalendarPlus className="w-4 h-4 text-[var(--primary)]" strokeWidth={1.75} />
          <span>
            Start {Math.max(...availableYears, settings.activeYear) + 1} season
            (copy recipients)
          </span>
        </button>
      </section>

      {/* Install PWA & Storage Status */}
      <section className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <Smartphone className="w-4 h-4 text-[var(--primary)]" strokeWidth={1.75} />
          <h2 className="text-sm font-semibold">Install on Mobile (PWA)</h2>
        </div>
        <p className="text-xs text-[var(--muted)] leading-relaxed">
          <strong>iPhone Safari:</strong> Tap <em>Share</em> →{" "}
          <em>Add to Home Screen</em>.
          <br />
          <strong>Android Chrome:</strong> Tap <em>Menu</em> →{" "}
          <em>Install app</em>.
        </p>

        <div className="pt-2 border-t border-[var(--border)] flex items-center gap-2 text-xs text-[var(--muted)]">
          <Database className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
          <span>
            Storage:{" "}
            <strong className="text-[var(--fg)]">
              {storageMode === "postgres"
                ? "Neon Postgres (synced across phones)"
                : "Local Dev JSON (.data/xmas-tracker.json)"}
            </strong>
          </span>
        </div>

        {securityWarnings.length > 0 && (
          <div className="p-2.5 rounded-xl bg-[var(--surface)] border border-[var(--warning)] text-xs text-[var(--warning)] space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Production Env Warning</span>
            </div>
            {securityWarnings.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
