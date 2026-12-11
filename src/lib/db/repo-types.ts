import type {
  Gift,
  GiftStatus,
  Member,
  Recipient,
  TrackerSnapshot,
  VoteValue,
} from "../types";

export interface UpsertGiftInput {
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
  memberId: string | null;
}

export interface TrackerRepository {
  getSnapshot(year?: number): Promise<TrackerSnapshot>;
  getMembers(): Promise<Member[]>;
  updateSettings(patch: {
    activeYear?: number;
    currencySymbol?: string;
    totalBudgetCents?: number;
  }): Promise<void>;
  upsertMember(input: { id?: string; name: string }): Promise<Member>;
  deleteMember(id: string): Promise<void>;
  upsertRecipient(input: {
    id?: string;
    year: number;
    name: string;
    groupLabel: string;
    budgetCents: number;
  }): Promise<Recipient>;
  deleteRecipient(id: string): Promise<void>;
  upsertGift(input: UpsertGiftInput): Promise<Gift>;
  updateGiftStatus(id: string, status: GiftStatus, memberId: string | null): Promise<void>;
  toggleGiftNeedsVote(id: string, needsVote: boolean, memberId: string | null): Promise<void>;
  castGiftVote(
    giftId: string,
    memberId: string,
    vote: VoteValue | null
  ): Promise<void>;
  deleteGift(id: string): Promise<void>;
  rolloverYear(fromYear: number, toYear: number): Promise<void>;
}
