import { neon } from "@neondatabase/serverless";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-http";
import {
  computeInitials,
  type Gift,
  type GiftStatus,
  type Member,
  type Recipient,
  type TrackerSnapshot,
  type VoteValue,
} from "../types";
import type { TrackerRepository, UpsertGiftInput } from "./repo-types";
import * as schema from "./schema";
import { createStarterSeed, DEFAULT_YEAR } from "./seed-data";

function getClient() {
  const url = (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.NEON_DATABASE_URL ||
    ""
  ).trim();
  if (!url) {
    throw new Error("DATABASE_URL / POSTGRES_URL is not configured.");
  }
  const sql = neon(url);
  const db = drizzle(sql, { schema });
  return { sql, db };
}

let initPromise: Promise<void> | null = null;

async function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = runBootstrap().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
}

async function runBootstrap(): Promise<void> {
  const { sql, db } = getClient();

  await sql`
    CREATE TABLE IF NOT EXISTS app_settings (
      id integer PRIMARY KEY,
      active_year integer NOT NULL DEFAULT 2026,
      currency_symbol text NOT NULL DEFAULT '£',
      total_budget_cents integer NOT NULL DEFAULT 65000
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS members (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name text NOT NULL,
      initials text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS recipients (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      year integer NOT NULL,
      name text NOT NULL,
      group_label text NOT NULL DEFAULT 'Family',
      budget_cents integer NOT NULL DEFAULT 5000,
      sort_order integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS gifts (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      year integer NOT NULL,
      recipient_id uuid NOT NULL REFERENCES recipients(id) ON DELETE CASCADE,
      title text NOT NULL,
      status text NOT NULL DEFAULT 'idea',
      price_cents integer NOT NULL DEFAULT 0,
      store text NOT NULL DEFAULT '',
      url text NOT NULL DEFAULT '',
      notes text NOT NULL DEFAULT '',
      hiding_spot text NOT NULL DEFAULT '',
      needs_vote boolean NOT NULL DEFAULT false,
      updated_by_member_id uuid REFERENCES members(id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS gift_votes (
      gift_id uuid NOT NULL REFERENCES gifts(id) ON DELETE CASCADE,
      member_id uuid NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      vote text NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (gift_id, member_id)
    );
  `;

  const existingSettings = await db.select().from(schema.appSettings).limit(1);
  if (existingSettings.length === 0) {
    const seed = createStarterSeed(DEFAULT_YEAR);
    await db
      .insert(schema.appSettings)
      .values(seed.settings)
      .onConflictDoNothing();

    const existingMembers = await db.select().from(schema.members).limit(1);
    if (existingMembers.length === 0) {
      await db.insert(schema.members).values(
        seed.members.map((m) => ({
          id: m.id,
          name: m.name,
          initials: m.initials,
        }))
      );
      await db.insert(schema.recipients).values(
        seed.recipients.map((r) => ({
          id: r.id,
          year: r.year,
          name: r.name,
          groupLabel: r.groupLabel,
          budgetCents: r.budgetCents,
          sortOrder: r.sortOrder,
        }))
      );
      await db.insert(schema.gifts).values(
        seed.gifts.map((g) => ({
          id: g.id,
          year: g.year,
          recipientId: g.recipientId,
          title: g.title,
          status: g.status,
          priceCents: g.priceCents,
          store: g.store,
          url: g.url,
          notes: g.notes,
          hidingSpot: g.hidingSpot,
          needsVote: g.needsVote,
          updatedByMemberId: g.updatedByMemberId,
        }))
      );
      for (const g of seed.gifts) {
        for (const [memberId, vote] of Object.entries(g.votes)) {
          await db
            .insert(schema.giftVotes)
            .values({ giftId: g.id, memberId, vote })
            .onConflictDoNothing();
        }
      }
    }
  }
}

export const postgresRepo: TrackerRepository = {
  async getSnapshot(requestedYear?: number): Promise<TrackerSnapshot> {
    await ensureInitialized();
    const { db } = getClient();

    const [settingsRow] = await db
      .select()
      .from(schema.appSettings)
      .where(eq(schema.appSettings.id, 1))
      .limit(1);

    const settings = settingsRow || {
      id: 1,
      activeYear: DEFAULT_YEAR,
      currencySymbol: "£",
      totalBudgetCents: 60000,
    };

    const targetYear = requestedYear ?? settings.activeYear;

    const allYearRows = await db
      .select({ year: schema.recipients.year })
      .from(schema.recipients);
    const yearsSet = new Set<number>([settings.activeYear, targetYear]);
    for (const row of allYearRows) yearsSet.add(row.year);
    const availableYears = Array.from(yearsSet).sort((a, b) => b - a);

    const memberRows = await db
      .select()
      .from(schema.members)
      .orderBy(asc(schema.members.createdAt));

    const recipientRows = await db
      .select()
      .from(schema.recipients)
      .where(eq(schema.recipients.year, targetYear))
      .orderBy(asc(schema.recipients.sortOrder), asc(schema.recipients.createdAt));

    const giftRows = await db
      .select()
      .from(schema.gifts)
      .where(eq(schema.gifts.year, targetYear))
      .orderBy(desc(schema.gifts.updatedAt));

    const giftIds = giftRows.map((g) => g.id);
    const voteRows =
      giftIds.length > 0
        ? await db
            .select()
            .from(schema.giftVotes)
            .where(inArray(schema.giftVotes.giftId, giftIds))
        : [];

    const votesByGift = new Map<string, Record<string, VoteValue>>();
    for (const v of voteRows) {
      const current = votesByGift.get(v.giftId) || {};
      if (v.vote === "like" || v.vote === "dislike") {
        current[v.memberId] = v.vote;
      }
      votesByGift.set(v.giftId, current);
    }

    return {
      settings,
      availableYears,
      members: memberRows.map((m) => ({
        id: m.id,
        name: m.name,
        initials: m.initials,
        createdAt: m.createdAt.toISOString(),
      })),
      recipients: recipientRows.map((r) => ({
        id: r.id,
        year: r.year,
        name: r.name,
        groupLabel: r.groupLabel,
        budgetCents: r.budgetCents,
        sortOrder: r.sortOrder,
        createdAt: r.createdAt.toISOString(),
      })),
      gifts: giftRows.map((g) => ({
        id: g.id,
        year: g.year,
        recipientId: g.recipientId,
        title: g.title,
        status: g.status as GiftStatus,
        priceCents: g.priceCents,
        store: g.store,
        url: g.url,
        notes: g.notes,
        hidingSpot: g.hidingSpot,
        needsVote: g.needsVote,
        updatedByMemberId: g.updatedByMemberId,
        createdAt: g.createdAt.toISOString(),
        updatedAt: g.updatedAt.toISOString(),
        votes: votesByGift.get(g.id) || {},
      })),
      storageMode: "postgres",
    };
  },

  async getMembers(): Promise<Member[]> {
    await ensureInitialized();
    const { db } = getClient();
    const rows = await db
      .select()
      .from(schema.members)
      .orderBy(asc(schema.members.createdAt));
    return rows.map((m) => ({
      id: m.id,
      name: m.name,
      initials: m.initials,
      createdAt: m.createdAt.toISOString(),
    }));
  },

  async updateSettings(patch): Promise<void> {
    await ensureInitialized();
    const { db } = getClient();
    const updateValues: Partial<typeof schema.appSettings.$inferInsert> = {};
    if (patch.activeYear !== undefined) updateValues.activeYear = patch.activeYear;
    if (patch.currencySymbol !== undefined) updateValues.currencySymbol = patch.currencySymbol;
    if (patch.totalBudgetCents !== undefined) updateValues.totalBudgetCents = patch.totalBudgetCents;
    if (Object.keys(updateValues).length === 0) return;

    await db
      .update(schema.appSettings)
      .set(updateValues)
      .where(eq(schema.appSettings.id, 1));
  },

  async upsertMember({ id, name }): Promise<Member> {
    await ensureInitialized();
    const { db } = getClient();
    const cleanName = name.trim();
    const initials = computeInitials(cleanName);

    if (id) {
      const [updated] = await db
        .update(schema.members)
        .set({ name: cleanName, initials })
        .where(eq(schema.members.id, id))
        .returning();
      if (updated) {
        return {
          id: updated.id,
          name: updated.name,
          initials: updated.initials,
          createdAt: updated.createdAt.toISOString(),
        };
      }
    }

    const [created] = await db
      .insert(schema.members)
      .values({ name: cleanName, initials })
      .returning();
    return {
      id: created.id,
      name: created.name,
      initials: created.initials,
      createdAt: created.createdAt.toISOString(),
    };
  },

  async deleteMember(id): Promise<void> {
    await ensureInitialized();
    const { db } = getClient();
    await db.delete(schema.members).where(eq(schema.members.id, id));
  },

  async upsertRecipient({ id, year, name, groupLabel, budgetCents }): Promise<Recipient> {
    await ensureInitialized();
    const { db } = getClient();
    const cleanName = name.trim();

    if (id) {
      const [updated] = await db
        .update(schema.recipients)
        .set({
          name: cleanName,
          groupLabel: groupLabel.trim() || "Family",
          budgetCents,
        })
        .where(eq(schema.recipients.id, id))
        .returning();
      if (updated) {
        return {
          id: updated.id,
          year: updated.year,
          name: updated.name,
          groupLabel: updated.groupLabel,
          budgetCents: updated.budgetCents,
          sortOrder: updated.sortOrder,
          createdAt: updated.createdAt.toISOString(),
        };
      }
    }

    const existing = await db
      .select({ id: schema.recipients.id })
      .from(schema.recipients)
      .where(eq(schema.recipients.year, year));

    const [created] = await db
      .insert(schema.recipients)
      .values({
        year,
        name: cleanName,
        groupLabel: groupLabel.trim() || "Family",
        budgetCents,
        sortOrder: existing.length,
      })
      .returning();

    return {
      id: created.id,
      year: created.year,
      name: created.name,
      groupLabel: created.groupLabel,
      budgetCents: created.budgetCents,
      sortOrder: created.sortOrder,
      createdAt: created.createdAt.toISOString(),
    };
  },

  async deleteRecipient(id): Promise<void> {
    await ensureInitialized();
    const { db } = getClient();
    await db.delete(schema.recipients).where(eq(schema.recipients.id, id));
  },

  async upsertGift(input: UpsertGiftInput): Promise<Gift> {
    await ensureInitialized();
    const { db } = getClient();
    const effectiveNeedsVote = input.status === "idea" ? input.needsVote : false;

    if (input.id) {
      const [updated] = await db
        .update(schema.gifts)
        .set({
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
          updatedAt: new Date(),
        })
        .where(eq(schema.gifts.id, input.id))
        .returning();

      if (updated) {
        if (effectiveNeedsVote && input.memberId) {
          await db
            .insert(schema.giftVotes)
            .values({ giftId: updated.id, memberId: input.memberId, vote: "like" })
            .onConflictDoNothing();
        }
        return {
          id: updated.id,
          year: updated.year,
          recipientId: updated.recipientId,
          title: updated.title,
          status: updated.status as GiftStatus,
          priceCents: updated.priceCents,
          store: updated.store,
          url: updated.url,
          notes: updated.notes,
          hidingSpot: updated.hidingSpot,
          needsVote: updated.needsVote,
          updatedByMemberId: updated.updatedByMemberId,
          createdAt: updated.createdAt.toISOString(),
          updatedAt: updated.updatedAt.toISOString(),
          votes: {},
        };
      }
    }

    const [created] = await db
      .insert(schema.gifts)
      .values({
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
      })
      .returning();

    const votes: Record<string, VoteValue> = {};
    if (effectiveNeedsVote && input.memberId) {
      await db
        .insert(schema.giftVotes)
        .values({ giftId: created.id, memberId: input.memberId, vote: "like" })
        .onConflictDoNothing();
      votes[input.memberId] = "like";
    }

    return {
      id: created.id,
      year: created.year,
      recipientId: created.recipientId,
      title: created.title,
      status: created.status as GiftStatus,
      priceCents: created.priceCents,
      store: created.store,
      url: created.url,
      notes: created.notes,
      hidingSpot: created.hidingSpot,
      needsVote: created.needsVote,
      updatedByMemberId: created.updatedByMemberId,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
      votes,
    };
  },

  async updateGiftStatus(id, status, memberId): Promise<void> {
    await ensureInitialized();
    const { db } = getClient();
    const updateFields: Partial<typeof schema.gifts.$inferInsert> = {
      status,
      updatedByMemberId: memberId,
      updatedAt: new Date(),
    };
    if (status !== "idea") {
      updateFields.needsVote = false;
    }
    await db
      .update(schema.gifts)
      .set(updateFields)
      .where(eq(schema.gifts.id, id));
  },

  async toggleGiftNeedsVote(id, needsVote, memberId): Promise<void> {
    await ensureInitialized();
    const { db } = getClient();
    await db
      .update(schema.gifts)
      .set({
        needsVote,
        updatedByMemberId: memberId,
        updatedAt: new Date(),
      })
      .where(eq(schema.gifts.id, id));

    if (needsVote && memberId) {
      await db
        .insert(schema.giftVotes)
        .values({ giftId: id, memberId, vote: "like" })
        .onConflictDoNothing();
    }
  },

  async castGiftVote(giftId, memberId, vote): Promise<void> {
    await ensureInitialized();
    const { db } = getClient();
    if (!vote) {
      await db
        .delete(schema.giftVotes)
        .where(
          and(
            eq(schema.giftVotes.giftId, giftId),
            eq(schema.giftVotes.memberId, memberId)
          )
        );
      return;
    }

    await db
      .insert(schema.giftVotes)
      .values({ giftId, memberId, vote, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [schema.giftVotes.giftId, schema.giftVotes.memberId],
        set: { vote, updatedAt: new Date() },
      });
  },

  async deleteGift(id): Promise<void> {
    await ensureInitialized();
    const { db } = getClient();
    await db.delete(schema.gifts).where(eq(schema.gifts.id, id));
  },

  async rolloverYear(fromYear, toYear): Promise<void> {
    await ensureInitialized();
    const { db } = getClient();
    const existingTarget = await db
      .select({ id: schema.recipients.id })
      .from(schema.recipients)
      .where(eq(schema.recipients.year, toYear))
      .limit(1);

    if (existingTarget.length === 0) {
      const sourceRecipients = await db
        .select()
        .from(schema.recipients)
        .where(eq(schema.recipients.year, fromYear))
        .orderBy(asc(schema.recipients.sortOrder));

      if (sourceRecipients.length > 0) {
        await db.insert(schema.recipients).values(
          sourceRecipients.map((r) => ({
            year: toYear,
            name: r.name,
            groupLabel: r.groupLabel,
            budgetCents: r.budgetCents,
            sortOrder: r.sortOrder,
          }))
        );
      }
    }

    await db
      .update(schema.appSettings)
      .set({ activeYear: toYear })
      .where(eq(schema.appSettings.id, 1));
  },
};
