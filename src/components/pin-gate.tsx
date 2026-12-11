"use client";

import { Delete, Lock, TreePine } from "lucide-react";
import { useState, useTransition } from "react";
import { unlockHouseholdAction } from "@/app/actions";
import type { Member } from "@/lib/types";

export function PinGate({
  members,
  initialMemberId,
}: {
  members: Member[];
  initialMemberId: string | null;
}) {
  const [selectedMemberId, setSelectedMemberId] = useState<string>(
    initialMemberId || members[0]?.id || ""
  );
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function submitPin(candidate: string) {
    if (!candidate.trim() || isPending) return;
    setError("");
    startTransition(async () => {
      const res = await unlockHouseholdAction(candidate, selectedMemberId);
      if (!res.ok) {
        setError(res.error || "Incorrect PIN");
        setPin("");
      }
    });
  }

  function pressDigit(digit: string) {
    if (isPending || pin.length >= 6) return;
    const next = pin + digit;
    setPin(next);
    setError("");
    if (next.length === 4) {
      submitPin(next);
    }
  }

  return (
    <main className="min-h-dvh flex items-center justify-center p-4 bg-[var(--bg)]">
      <div className="w-full max-w-sm bg-[var(--card)] border border-[var(--border)] rounded-3xl p-6 shadow-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--primary)]">
            <TreePine className="w-6 h-6" strokeWidth={1.75} />
          </div>
          <h1 className="text-lg font-bold tracking-tight">Xmas Present Tracker</h1>
          <p className="text-xs text-[var(--muted)]">
            Enter your household PIN to unlock the shared list
          </p>
        </div>

        {members.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs text-center text-[var(--muted)]">
              Who is shopping?
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {members.map((m) => {
                const active = selectedMemberId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMemberId(m.id)}
                    className={`inline-flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full text-xs font-medium border transition ${
                      active
                        ? "bg-[var(--primary)] text-[var(--primary-fg)] border-[var(--primary)]"
                        : "bg-[var(--surface)] text-[var(--fg)] border-[var(--border)]"
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full text-xs font-bold flex items-center justify-center ${
                        active
                          ? "bg-[var(--card)] text-[var(--fg)]"
                          : "bg-[var(--card)] text-[var(--fg)]"
                      }`}
                    >
                      {m.initials}
                    </span>
                    <span>{m.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="space-y-2">
          <div className="flex justify-center gap-3 py-1">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={`w-3.5 h-3.5 rounded-full border-2 transition ${
                  idx < pin.length
                    ? "bg-[var(--primary)] border-[var(--primary)]"
                    : "bg-[var(--surface)] border-[var(--border-strong)]"
                }`}
              />
            ))}
          </div>
          <div className="h-4 text-center text-xs font-medium text-[var(--danger)]">
            {error}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 max-w-[260px] mx-auto">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button
              key={d}
              type="button"
              disabled={isPending}
              onClick={() => pressDigit(d)}
              className="h-14 rounded-2xl bg-[var(--surface)] border border-[var(--border)] text-lg font-semibold tabular-nums active:scale-95 transition"
            >
              {d}
            </button>
          ))}
          <div className="flex items-center justify-center text-[var(--muted)]">
            <Lock className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={() => pressDigit("0")}
            className="h-14 rounded-2xl bg-[var(--surface)] border border-[var(--border)] text-lg font-semibold tabular-nums active:scale-95 transition"
          >
            0
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() => {
              setPin((p) => p.slice(0, -1));
              setError("");
            }}
            aria-label="Backspace"
            className="h-14 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center active:scale-95 transition"
          >
            <Delete className="w-5 h-5" strokeWidth={1.75} />
          </button>
        </div>

        {/* Fallback passphrase input for longer custom HOUSEHOLD_PIN env vars */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitPin(pin);
          }}
          className="pt-2 border-t border-[var(--border)] flex gap-2"
        >
          <input
            type="password"
            value={pin}
            onChange={(e) => {
              setPin(e.target.value);
              setError("");
            }}
            placeholder="Or enter passphrase..."
            className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-base sm:text-sm"
          />
          <button
            type="submit"
            disabled={isPending || !pin.trim()}
            className="px-4 py-2 rounded-xl bg-[var(--primary)] text-[var(--primary-fg)] text-xs font-semibold disabled:opacity-50"
          >
            Unlock
          </button>
        </form>
      </div>
    </main>
  );
}
