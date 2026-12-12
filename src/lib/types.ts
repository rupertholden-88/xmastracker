export type GiftStatus = "idea" | "bought" | "arrived" | "wrapped";
export type VoteValue = "like" | "dislike";

export const STATUS_ORDER: GiftStatus[] = ["idea", "bought", "arrived", "wrapped"];

export const STATUS_LABELS: Record<GiftStatus, string> = {
  idea: "Idea",
  bought: "Bought",
  arrived: "Arrived",
  wrapped: "Wrapped",
};

export interface AppSettings {
  id: number;
  activeYear: number;
  currencySymbol: string;
  totalBudgetCents: number;
}

export interface Member {
  id: string;
  name: string;
  initials: string;
  createdAt: string;
}

export interface Recipient {
  id: string;
  year: number;
  name: string;
  groupLabel: string;
  budgetCents: number;
  sortOrder: number;
  createdAt: string;
}

export interface GiftVote {
  giftId: string;
  memberId: string;
  vote: VoteValue;
  updatedAt: string;
}

export interface Gift {
  id: string;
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
  updatedByMemberId: string | null;
  createdAt: string;
  updatedAt: string;
  votes: Record<string, VoteValue>;
}

export interface TrackerSnapshot {
  settings: AppSettings;
  availableYears: number[];
  members: Member[];
  recipients: Recipient[];
  gifts: Gift[];
  storageMode: "postgres" | "local";
}

export function formatMoney(cents: number, currency = "£"): string {
  const amount = (Number(cents) || 0) / 100;
  const formatted = amount % 1 === 0 ? amount.toFixed(0) : amount.toFixed(2);
  return `${currency}${formatted}`;
}

export function parseProductUrl(rawUrl: string): URL | null {
  const text = rawUrl.trim();
  if (!text || /\s/.test(text)) return null;

  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      url.username || url.password || !url.hostname.includes(".")
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

export function extractDomain(rawUrl: string): string {
  return parseProductUrl(rawUrl)?.hostname.replace(/^www\./, "") || "";
}

export function isAmazonDomain(domain: string): boolean {
  return /(?:^|\.)amazon\.(?:co\.(?:uk|jp|za)|com(?:\.(?:au|be|br|mx|tr|sg))?|ca|de|es|fr|ie|in|it|nl|pl|se|ae|sa|eg)$/i.test(domain);
}

export function amazonUkPriceHistoryUrl(url: URL | null): string {
  if (!url || extractDomain(url.href) !== "amazon.co.uk") return "";
  const asin = url.pathname.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([a-z0-9]{10})(?:\/|$)/i)?.[1];
  return asin ? `https://uk.camelcamelcamel.com/product/${asin.toUpperCase()}` : "";
}

export function formatStoreFromDomain(domain: string): string {
  if (!domain) return "";
  if (isAmazonDomain(domain) || domain === "amzn.to" || domain === "amzn.eu" || domain === "a.co") {
    return "Amazon";
  }
  const root = domain.split(".")[0] || domain;
  return root.charAt(0).toUpperCase() + root.slice(1);
}

export function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function giftNeedsMemberVote(gift: Gift, memberId: string | null): boolean {
  if (!memberId) return false;
  if (gift.status !== "idea" || !gift.needsVote) return false;
  return !gift.votes[memberId];
}

export function giftIsAgreedIdea(gift: Gift, members: Member[]): boolean {
  if (gift.status !== "idea" || !gift.needsVote || members.length === 0) return false;
  return members.every((m) => gift.votes[m.id] === "like");
}
