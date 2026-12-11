"use server";

import { revalidatePath } from "next/cache";
import {
  clearSessionCookie,
  createSessionCookie,
  getActiveMemberIdCookie,
  isSessionUnlocked,
  setActiveMemberIdCookie,
  verifyPinMatch,
} from "@/lib/auth";
import { getRepository } from "@/lib/db";
import { fetchLinkPreview, type LinkPreviewResult } from "@/lib/link-preview";
import type { GiftStatus, VoteValue } from "@/lib/types";

async function requireUnlocked(): Promise<string | null> {
  const unlocked = await isSessionUnlocked();
  if (!unlocked) {
    throw new Error("Household session is locked.");
  }
  return getActiveMemberIdCookie();
}

export async function unlockHouseholdAction(
  pin: string,
  memberId?: string
): Promise<{ ok: boolean; error?: string }> {
  if (!verifyPinMatch(pin)) {
    return { ok: false, error: "Incorrect PIN" };
  }
  await createSessionCookie();
  if (memberId) {
    await setActiveMemberIdCookie(memberId);
  }
  revalidatePath("/");
  return { ok: true };
}

export async function lockHouseholdAction(): Promise<void> {
  await clearSessionCookie();
  revalidatePath("/");
}

export async function switchMemberAction(memberId: string): Promise<void> {
  await requireUnlocked();
  await setActiveMemberIdCookie(memberId);
  revalidatePath("/");
}

export async function fetchLinkPreviewAction(url: string): Promise<LinkPreviewResult> {
  await requireUnlocked();
  return fetchLinkPreview(url);
}

export async function upsertGiftAction(input: {
  id?: string;
  year: number;
  recipientId: string;
  title: string;
  status: GiftStatus;
  priceCents: number;
  store: string;
  url: string;
  notes: string;
  hidingSpot: string;
  needsVote: boolean;
}): Promise<void> {
  const memberId = await requireUnlocked();
  const repo = getRepository();
  await repo.upsertGift({ ...input, memberId });
  revalidatePath("/");
}

export async function updateGiftStatusAction(
  giftId: string,
  status: GiftStatus
): Promise<void> {
  const memberId = await requireUnlocked();
  const repo = getRepository();
  await repo.updateGiftStatus(giftId, status, memberId);
  revalidatePath("/");
}

export async function toggleGiftNeedsVoteAction(
  giftId: string,
  needsVote: boolean
): Promise<void> {
  const memberId = await requireUnlocked();
  const repo = getRepository();
  await repo.toggleGiftNeedsVote(giftId, needsVote, memberId);
  revalidatePath("/");
}

export async function castVoteAction(
  giftId: string,
  vote: VoteValue | null
): Promise<void> {
  const memberId = await requireUnlocked();
  if (!memberId) return;
  const repo = getRepository();
  await repo.castGiftVote(giftId, memberId, vote);
  revalidatePath("/");
}

export async function deleteGiftAction(giftId: string): Promise<void> {
  await requireUnlocked();
  const repo = getRepository();
  await repo.deleteGift(giftId);
  revalidatePath("/");
}

export async function updateSettingsAction(patch: {
  activeYear?: number;
  currencySymbol?: string;
  totalBudgetCents?: number;
}): Promise<void> {
  await requireUnlocked();
  const repo = getRepository();
  await repo.updateSettings(patch);
  revalidatePath("/");
}

export async function upsertRecipientAction(input: {
  id?: string;
  year: number;
  name: string;
  groupLabel: string;
  budgetCents: number;
}): Promise<void> {
  await requireUnlocked();
  const repo = getRepository();
  await repo.upsertRecipient(input);
  revalidatePath("/");
}

export async function deleteRecipientAction(id: string): Promise<void> {
  await requireUnlocked();
  const repo = getRepository();
  await repo.deleteRecipient(id);
  revalidatePath("/");
}

export async function upsertMemberAction(input: {
  id?: string;
  name: string;
}): Promise<void> {
  await requireUnlocked();
  const repo = getRepository();
  const saved = await repo.upsertMember(input);
  if (!input.id) {
    await setActiveMemberIdCookie(saved.id);
  }
  revalidatePath("/");
}

export async function deleteMemberAction(id: string): Promise<void> {
  await requireUnlocked();
  const repo = getRepository();
  await repo.deleteMember(id);
  revalidatePath("/");
}

export async function rolloverYearAction(
  fromYear: number,
  toYear: number
): Promise<void> {
  await requireUnlocked();
  const repo = getRepository();
  await repo.rolloverYear(fromYear, toYear);
  revalidatePath("/");
}
