import { extractDomain, formatStoreFromDomain } from "./types";

export interface LinkPreviewResult {
  url: string;
  title: string;
  store: string;
  price: string;
}

function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "::1" ||
    host === "[::1]"
  ) {
    return true;
  }
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function extractMetaContent(html: string, keys: string[]): string {
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const patterns = [
      new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, "i"),
      new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`, "i"),
    ];
    for (const re of patterns) {
      const match = html.match(re);
      if (match?.[1]) {
        return decodeHtmlEntities(match[1]);
      }
    }
  }
  return "";
}

export async function fetchLinkPreview(rawUrl: string): Promise<LinkPreviewResult> {
  const trimmed = rawUrl.trim();
  const normalized = trimmed.startsWith("http://") || trimmed.startsWith("https://")
    ? trimmed
    : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return { url: trimmed, title: "", store: "", price: "" };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { url: trimmed, title: "", store: "", price: "" };
  }

  const domain = extractDomain(parsed.toString());
  const fallbackStore = formatStoreFromDomain(domain);

  if (isBlockedHostname(parsed.hostname)) {
    return { url: parsed.toString(), title: "", store: fallbackStore, price: "" };
  }

  try {
    const res = await fetch(parsed.toString(), {
      signal: AbortSignal.timeout(4000),
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; XmasPresentTracker/1.0)",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
    });

    if (!res.ok) {
      return { url: parsed.toString(), title: "", store: fallbackStore, price: "" };
    }

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) {
      return { url: parsed.toString(), title: "", store: fallbackStore, price: "" };
    }

    const rawHtml = await res.text();
    const headChunk = rawHtml.slice(0, 120_000);

    let title = extractMetaContent(headChunk, ["og:title", "twitter:title"]);
    if (!title) {
      const titleMatch = headChunk.match(/<title[^>]*>([^<]+)<\/title>/i);
      if (titleMatch?.[1]) {
        title = decodeHtmlEntities(titleMatch[1]);
      }
    }

    const siteName = extractMetaContent(headChunk, ["og:site_name"]);
    const rawPrice = extractMetaContent(headChunk, [
      "product:price:amount",
      "og:price:amount",
    ]);
    const cleanPrice = rawPrice.replace(/[^0-9.]/g, "");

    return {
      url: parsed.toString(),
      title: title.slice(0, 140),
      store: (siteName || fallbackStore).slice(0, 60),
      price: cleanPrice,
    };
  } catch {
    return { url: parsed.toString(), title: "", store: fallbackStore, price: "" };
  }
}
