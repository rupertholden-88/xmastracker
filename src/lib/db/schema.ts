import {
  boolean,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const appSettings = pgTable("app_settings", {
  id: integer("id").primaryKey(),
  activeYear: integer("active_year").notNull().default(2026),
  currencySymbol: text("currency_symbol").notNull().default("£"),
  totalBudgetCents: integer("total_budget_cents").notNull().default(65000),
});

export const members = pgTable("members", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  initials: text("initials").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const recipients = pgTable("recipients", {
  id: uuid("id").defaultRandom().primaryKey(),
  year: integer("year").notNull(),
  name: text("name").notNull(),
  groupLabel: text("group_label").notNull().default("Family"),
  budgetCents: integer("budget_cents").notNull().default(5000),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const gifts = pgTable("gifts", {
  id: uuid("id").defaultRandom().primaryKey(),
  year: integer("year").notNull(),
  recipientId: uuid("recipient_id")
    .notNull()
    .references(() => recipients.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  status: text("status").notNull().default("idea"), // idea | bought | arrived | wrapped
  priceCents: integer("price_cents").notNull().default(0),
  store: text("store").notNull().default(""),
  url: text("url").notNull().default(""),
  notes: text("notes").notNull().default(""),
  hidingSpot: text("hiding_spot").notNull().default(""),
  needsVote: boolean("needs_vote").notNull().default(false),
  updatedByMemberId: uuid("updated_by_member_id").references(() => members.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const giftVotes = pgTable(
  "gift_votes",
  {
    giftId: uuid("gift_id")
      .notNull()
      .references(() => gifts.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id, { onDelete: "cascade" }),
    vote: text("vote").notNull(), // like | dislike
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.giftId, table.memberId] })]
);
