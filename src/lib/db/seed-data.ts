import type { AppSettings, Gift, Member, Recipient } from "../types";

export const DEFAULT_YEAR = new Date().getFullYear();

export interface SeedPayload {
  settings: AppSettings;
  members: Member[];
  recipients: Recipient[];
  gifts: Gift[];
}

export function createStarterSeed(year = DEFAULT_YEAR): SeedPayload {
  const now = new Date().toISOString();
  const m1 = "11111111-1111-4111-8111-111111111111";

  return {
    settings: {
      id: 1,
      activeYear: year,
      currencySymbol: "£",
      totalBudgetCents: 50000,
    },
    members: [{ id: m1, name: "Rupert", initials: "R", createdAt: now }],
    recipients: [],
    gifts: [],
  };
}
