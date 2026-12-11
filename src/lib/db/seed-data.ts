import type { AppSettings, Gift, Member, Recipient } from "../types";

export const DEFAULT_YEAR = 2026;

export interface SeedPayload {
  settings: AppSettings;
  members: Member[];
  recipients: Recipient[];
  gifts: Gift[];
}

export function createStarterSeed(year = DEFAULT_YEAR): SeedPayload {
  const now = new Date().toISOString();
  const m1 = "11111111-1111-4111-8111-111111111111";
  const m2 = "22222222-2222-4222-8222-222222222222";

  const r1 = "33333333-3333-4333-8333-333333333331";
  const r2 = "33333333-3333-4333-8333-333333333332";
  const r3 = "33333333-3333-4333-8333-333333333333";
  const r4 = "33333333-3333-4333-8333-333333333334";

  return {
    settings: {
      id: 1,
      activeYear: year,
      currencySymbol: "£",
      totalBudgetCents: 60000,
    },
    members: [
      { id: m1, name: "Rupert", initials: "R", createdAt: now },
      { id: m2, name: "Sarah", initials: "S", createdAt: now },
    ],
    recipients: [
      { id: r1, year, name: "Leo", groupLabel: "Kids", budgetCents: 18000, sortOrder: 0, createdAt: now },
      { id: r2, year, name: "Maya", groupLabel: "Kids", budgetCents: 18000, sortOrder: 1, createdAt: now },
      { id: r3, year, name: "Mum & Dad", groupLabel: "Family", budgetCents: 15000, sortOrder: 2, createdAt: now },
      { id: r4, year, name: "Grandma", groupLabel: "Family", budgetCents: 9000, sortOrder: 3, createdAt: now },
    ],
    gifts: [
      {
        id: "44444444-4444-4444-8444-444444444401",
        year,
        recipientId: r1,
        title: "LEGO Technic Rescue Helicopter",
        status: "wrapped",
        priceCents: 7499,
        store: "Argos",
        url: "https://www.argos.co.uk",
        notes: "Batteries included",
        hidingSpot: "Top of spare wardrobe",
        needsVote: false,
        updatedByMemberId: m1,
        createdAt: now,
        updatedAt: now,
        votes: {},
      },
      {
        id: "44444444-4444-4444-8444-444444444402",
        year,
        recipientId: r1,
        title: "Kids Waterproof GPS Watch",
        status: "idea",
        priceCents: 2900,
        store: "Decathlon",
        url: "https://www.decathlon.co.uk",
        notes: "Blue strap — what do you think?",
        hidingSpot: "",
        needsVote: true,
        updatedByMemberId: m1,
        createdAt: now,
        updatedAt: now,
        votes: { [m1]: "like" },
      },
      {
        id: "44444444-4444-4444-8444-444444444403",
        year,
        recipientId: r2,
        title: "Posca Paint Pens 24-Pack",
        status: "bought",
        priceCents: 3800,
        store: "Cass Art",
        url: "https://www.cassart.co.uk",
        notes: "Arriving Thursday",
        hidingSpot: "",
        needsVote: false,
        updatedByMemberId: m2,
        createdAt: now,
        updatedAt: now,
        votes: {},
      },
      {
        id: "44444444-4444-4444-8444-444444444404",
        year,
        recipientId: r3,
        title: "National Trust Membership",
        status: "arrived",
        priceCents: 11200,
        store: "National Trust",
        url: "https://www.nationaltrust.org.uk",
        notes: "Print gift certificate",
        hidingSpot: "Desk drawer",
        needsVote: false,
        updatedByMemberId: m2,
        createdAt: now,
        updatedAt: now,
        votes: {},
      },
      {
        id: "44444444-4444-4444-8444-444444444405",
        year,
        recipientId: r4,
        title: "Cashmere Bed Socks & Tea Set",
        status: "idea",
        priceCents: 4600,
        store: "John Lewis",
        url: "https://www.johnlewis.com",
        notes: "Cream colourway",
        hidingSpot: "",
        needsVote: false,
        updatedByMemberId: m2,
        createdAt: now,
        updatedAt: now,
        votes: {},
      },
    ],
  };
}
