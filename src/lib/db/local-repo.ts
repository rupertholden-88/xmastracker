import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  computeInitials,
  type AppSettings,
  type Gift,
  type Member,
  type Recipient,
  type TrackerSnapshot,
} from "../types";
import type { TrackerRepository, UpsertGiftInput } from "./repo-types";
import { createStarterSeed, DEFAULT_YEAR } from "./seed-data";

interface LocalStoreFile {
  settings: AppSettings;
  members: Member[];
  recipients: Recipient[];
  gifts: Gift[];
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "xmas-tracker.json");

async function loadStore(): Promise<LocalStoreFile> {
  try {
    const raw = await readFile(DATA_FILE, "utf8");
    return JSON.parse(raw) as LocalStoreFile;
  } catch {
    const seed = createStarterSeed(DEFAULT_YEAR);
    await saveStore(seed);
    return seed;
  }
}

async function saveStore(data: LocalStoreFile): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(DATA_FILE, JSON.stringify(data, null, 2), "utf8");
}

export const localRepo: TrackerRepository = {
  async getSnapshot(requestedYear?: number): Promise<TrackerSnapshot> {
    const store = await loadStore();
    const targetYear = requestedYear ?? store.settings.activeYear;
    const years = new Set<number>([store.settings.activeYear, targetYear]);
    for (const r of store.recipients) years.add(r.year);

    return {
      settings: store.settings,
      availableYears: Array.from(years).sort((a, b) => b - a),
      members: store.members,
      recipients: store.recipients
        .filter((r) => r.year === targetYear)
        .sort((a, b) => a.sortOrder - b.sortOrder),
      gifts: store.gifts
        .filter((g) => g.year === targetYear)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      storageMode: "local",
    };
  },

  async getMembers(): Promise<Member[]> {
    const store = await loadStore();
    return store.members;
  },

  async updateSettings(patch): Promise<void> {
    const store = await loadStore();
    store.settings = {
      ...store.settings,
      ...(patch.activeYear !== undefined ? { activeYear: patch.activeYear } : {}),
      ...(patch.currencySymbol !== undefined ? { currencySymbol: patch.currencySymbol } : {}),
      ...(patch.totalBudgetCents !== undefined ? { totalBudgetCents: patch.totalBudgetCents } : {}),
    };
    await saveStore(store);
  },

  async upsertMember({ id, name }): Promise<Member> {
    const store = await loadStore();
    const cleanName = name.trim();
    const initials = computeInitials(cleanName);
    if (id) {
      const existing = store.members.find((m) => m.id === id);
      if (existing) {
        existing.name = cleanName;
        existing.initials = initials;
        await saveStore(store);
        return existing;
      }
    }
    const created: Member = {
      id: randomUUID(),
      name: cleanName,
      initials,
      createdAt: new Date().toISOString(),
    };
    store.members.push(created);
    await saveStore(store);
    return created;
  },

  async deleteMember(id): Promise<void> {
    const store = await loadStore();
    store.members = store.members.filter((m) => m.id !== id);
    for (const g of store.gifts) {
      if (g.updatedByMemberId === id) g.updatedByMemberId = null;
      delete g.votes[id];
    }
    await saveStore(store);
  },

  async upsertRecipient({ id, year, name, groupLabel, budgetCents }): Promise<Recipient> {
    const store = await loadStore();
    const cleanName = name.trim();
    if (id) {
      const existing = store.recipients.find((r) => r.id === id);
      if (existing) {
        existing.name = cleanName;
        existing.groupLabel = groupLabel.trim() || "Family";
        existing.budgetCents = budgetCents;
        await saveStore(store);
        return existing;
      }
    }
    const created: Recipient = {
      id: randomUUID(),
      year,
      name: cleanName,
      groupLabel: groupLabel.trim() || "Family",
      budgetCents,
      sortOrder: store.recipients.filter((r) => r.year === year).length,
      createdAt: new Date().toISOString(),
    };
    store.recipients.push(created);
    await saveStore(store);
    return created;
  },

  async deleteRecipient(id): Promise<void> {
    const store = await loadStore();
    store.recipients = store.recipients.filter((r) => r.id !== id);
    store.gifts = store.gifts.filter((g) => g.recipientId !== id);
    await saveStore(store);
  },

  async upsertGift(input: UpsertGiftInput): Promise<Gift> {
    const store = await loadStore();
    const now = new Date().toISOString();
    const effectiveNeedsVote = input.status === "idea" ? input.needsVote : false;

    if (input.id) {
      const existing = store.gifts.find((g) => g.id === input.id);
      if (existing) {
        existing.recipientId = input.recipientId;
        existing.title = input.title.trim();
        existing.status = input.status;
        existing.priceCents = input.priceCents;
        existing.store = input.store.trim();
        existing.url = input.url.trim();
        existing.notes = input.notes.trim();
        existing.hidingSpot = input.hidingSpot.trim();
        existing.needsVote = effectiveNeedsVote;
        existing.updatedByMemberId = input.memberId;
        existing.updatedAt = now;
        if (effectiveNeedsVote && input.memberId && !existing.votes[input.memberId]) {
          existing.votes[input.memberId] = "like";
        }
        await saveStore(store);
        return existing;
      }
    }

    const created: Gift = {
      id: randomUUID(),
      year: input.year,
      recipientId: input.recipientId,
      title: input.title.trim(),
      status: input.status,
      priceCents: input.priceCents,
      store: input.store.trim(),
      url: input.url.trim(),
      notes: input.notes.trim(),
      hidingSpot: input.hidingSpot.trim(),
      needsVote: effectiveNeedsVote,
      updatedByMemberId: input.memberId,
      createdAt: now,
      updatedAt: now,
      votes: effectiveNeedsVote && input.memberId ? { [input.memberId]: "like" } : {},
    };
    store.gifts.unshift(created);
    await saveStore(store);
    return created;
  },

  async updateGiftStatus(id, status, memberId): Promise<void> {
    const store = await loadStore();
    const gift = store.gifts.find((g) => g.id === id);
    if (!gift) return;
    gift.status = status;
    if (status !== "idea") {
      gift.needsVote = false;
    }
    gift.updatedByMemberId = memberId;
    gift.updatedAt = new Date().toISOString();
    await saveStore(store);
  },

  async toggleGiftNeedsVote(id, needsVote, memberId): Promise<void> {
    const store = await loadStore();
    const gift = store.gifts.find((g) => g.id === id);
    if (!gift) return;
    gift.needsVote = needsVote;
    gift.updatedByMemberId = memberId;
    gift.updatedAt = new Date().toISOString();
    if (needsVote && memberId && !gift.votes[memberId]) {
      gift.votes[memberId] = "like";
    }
    await saveStore(store);
  },

  async castGiftVote(giftId, memberId, vote): Promise<void> {
    const store = await loadStore();
    const gift = store.gifts.find((g) => g.id === giftId);
    if (!gift) return;
    if (!vote) {
      delete gift.votes[memberId];
    } else {
      gift.votes[memberId] = vote;
    }
    await saveStore(store);
  },

  async deleteGift(id): Promise<void> {
    const store = await loadStore();
    store.gifts = store.gifts.filter((g) => g.id !== id);
    await saveStore(store);
  },

  async rolloverYear(fromYear, toYear): Promise<void> {
    const store = await loadStore();
    const hasTarget = store.recipients.some((r) => r.year === toYear);
    if (!hasTarget) {
      const now = new Date().toISOString();
      const source = store.recipients.filter((r) => r.year === fromYear);
      for (const r of source) {
        store.recipients.push({
          id: randomUUID(),
          year: toYear,
          name: r.name,
          groupLabel: r.groupLabel,
          budgetCents: r.budgetCents,
          sortOrder: r.sortOrder,
          createdAt: now,
        });
      }
    }
    store.settings.activeYear = toYear;
    await saveStore(store);
  },
};
