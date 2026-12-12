import { isIP } from "node:net";
import { amazonUkPriceHistoryUrl, extractDomain, formatStoreFromDomain, isAmazonDomain, parseProductUrl } from "./types";

export interface LinkPreviewResult {
  url: string;
  title: string;
  store: string;
  price: string;
  priceCurrency: string;
  source: "page" | "link" | "unavailable";
  historyUrl?: string;
  historyIssue?: "request-failed" | "page-unreadable" | "no-price";
  trackedPrice?: {
    amount: string;
    checkedOn: string;
    seller: "Amazon" | "third-party seller";
    recent: boolean;
    url: string;
    lowest?: string;
    average?: string;
  };
}

const MAX_HTML_BYTES = 1_000_000;
const ENTITY_VALUES: Record<string, string> = {
  amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", pound: "£", euro: "€",
};

function decodeHtml(text: string): string {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, key: string) => {
    if (key.startsWith("#")) {
      const hex = key[1]?.toLowerCase() === "x";
      const code = Number.parseInt(key.slice(hex ? 2 : 1), hex ? 16 : 10);
      return code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    }
    return Object.hasOwn(ENTITY_VALUES, key) ? ENTITY_VALUES[key] : entity;
  }).replace(/\s+/g, " ").trim();
}

function attributes(tag: string): Map<string, string> {
  return new Map(Array.from(
    tag.matchAll(/([^\s=<>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g),
    ([, name, double, single, bare]) => [name.toLowerCase(), double ?? single ?? bare]
  ));
}

function cleanPrice(raw: unknown): string {
  if (typeof raw !== "number" && typeof raw !== "string") return "";
  const value = String(raw).trim();
  return /^\d+(?:\.\d+)?$/.test(value) && Number.isFinite(Number(value)) ? value : "";
}

function productNodes(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.flatMap(productNodes);
  if (!value || typeof value !== "object") return [];
  const node = value as Record<string, unknown>;
  const types = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
  if (types.some((type) => typeof type === "string" && /^(?:https?:\/\/schema\.org\/)?Product$/.test(type))) {
    return [node];
  }
  return [...productNodes(node["@graph"]), ...productNodes(node.mainEntity)];
}

function offerPrice(value: unknown): { price: string; priceCurrency: string } {
  const offers = Array.isArray(value) ? value : [value];
  const prices = offers.flatMap((offer: unknown) => {
    if (!offer || typeof offer !== "object") return [];
    const data = offer as Record<string, unknown>;
    // AggregateOffer ranges do not identify a single purchasable price.
    const price = cleanPrice(data.price);
    const priceCurrency = typeof data.priceCurrency === "string" ? data.priceCurrency.toUpperCase() : "";
    return price ? [{ price, priceCurrency }] : [];
  });
  const first = prices[0];
  return first && prices.every((p) => Number(p.price) === Number(first.price) && p.priceCurrency === first.priceCurrency)
    ? first
    : { price: "", priceCurrency: "" };
}

function amazonOfferPrice(html: string, domain: string) {
  const prices = new Set<string>();
  const priceCurrency = domain === "amazon.co.uk" ? "GBP" : domain === "amazon.com" ? "USD" : "";
  if (!priceCurrency) return { price: "", priceCurrency: "" };

  const symbol = priceCurrency === "GBP" ? "£" : "$";
  for (const [, wrapper, child, value] of html.matchAll(/<span\b([^>]*)>\s*<span\b([^>]*)>([^<]+)<\/span>/gi)) {
    const wrapperClasses = attributes(wrapper).get("class")?.split(/\s+/) || [];
    if (!wrapperClasses.includes("a-price") || !wrapperClasses.includes("priceToPay")) continue;
    if (!attributes(child).get("class")?.split(/\s+/).includes("a-offscreen")) continue;
    const amount = decodeHtml(value);
    if (!amount.startsWith(symbol)) continue;
    const digits = amount.slice(symbol.length).trim();
    if (/^(?:\d+|\d{1,3}(?:,\d{3})+)\.\d{2}$/.test(digits)) {
      prices.add(digits.replaceAll(",", ""));
    }
  }
  const price = prices.size === 1 ? [...prices][0] : "";
  return { price, priceCurrency: price ? priceCurrency : "" };
}

function pageDetails(html: string, domain: string) {
  const metadata = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
    const attrs = attributes(tag);
    const name = (attrs.get("property") ?? attrs.get("name") ?? attrs.get("itemprop"))?.toLowerCase();
    const content = attrs.get("content");
    if (name && content && !metadata.has(name)) metadata.set(name, decodeHtml(content));
  }
  const meta = (...keys: string[]) => keys.map((key) => metadata.get(key)).find(Boolean) || "";

  const products = new Map<string, Record<string, unknown>>();
  for (const [, attrs, script] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (attributes(attrs).get("type")?.toLowerCase() !== "application/ld+json") continue;
    try {
      for (const product of productNodes(JSON.parse(script))) {
        if (typeof product.name === "string") products.set(product.name, product);
      }
    } catch {
      // A malformed structured-data block must not prevent other metadata from being read.
    }
  }
  const product = products.size === 1 ? products.values().next().value : undefined;
  const structuredPrice = offerPrice(product?.offers);
  const pageTitle = decodeHtml(html.match(/<title\b[^>]*>([^<]*)<\/title>/i)?.[1] || "");
  const amazonTitle = isAmazonDomain(domain)
    ? decodeHtml(html.match(/<span\b[^>]*\bid=["']productTitle["'][^>]*>([^<]+)<\/span>/i)?.[1] || "")
    : "";
  const title = amazonTitle || (typeof product?.name === "string" ? product.name.trim() : "") ||
    meta("og:title", "twitter:title") || pageTitle;

  const fallbackPrice = cleanPrice(meta("product:price:amount", "og:price:amount", "price"));
  const fallbackCurrency = meta("product:price:currency", "og:price:currency", "pricecurrency").toUpperCase();
  const offer = structuredPrice.price
    ? structuredPrice
    : fallbackPrice
      ? { price: fallbackPrice, priceCurrency: fallbackCurrency }
      : amazonOfferPrice(amazonTitle ? html : "", domain);
  return {
    title: /^(?:robot check|just a moment\.?\.?\.?|access denied|attention required|amazon(?:\.[a-z.]+)?(?:\s*[:–-]\s*sign[ -]?in)?)$/i.test(title) ? "" : title,
    store: meta("og:site_name"),
    ...offer,
  };
}

function fallbackDetails(url: URL): LinkPreviewResult {
  const domain = extractDomain(url.href);
  let title = "";
  if (isAmazonDomain(domain)) {
    const slug = url.pathname.match(/^\/([^/]+)\/(?:dp|gp\/product)\/[a-z0-9]{10}(?:\/|$)/i)?.[1];
    if (slug) {
      try {
        const words = decodeURIComponent(slug).replace(/[-_]+/g, " ").trim();
        if (/\p{L}/u.test(words)) title = words.slice(0, 140);
      } catch {
        // Keep the retailer and original link if its slug cannot be decoded.
      }
    }
  }
  return {
    url: url.href,
    title,
    store: formatStoreFromDomain(domain),
    price: "",
    priceCurrency: "",
    source: title ? "link" : "unavailable",
  };
}

async function readHtml(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let html = "";
  let remaining = MAX_HTML_BYTES;
  try {
    while (remaining > 0) {
      const { done, value } = await reader.read();
      if (done) break;
      html += decoder.decode(value.subarray(0, remaining), { stream: true });
      remaining -= value.length;
    }
    return html + decoder.decode();
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

function isStorefrontUrl(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  return !isIP(host.replace(/^\[|\]$/g, "")) &&
    !/\.(?:localhost|local|internal)$/.test(host.replace(/\.$/, ""));
}

function trackedGbpAmount(value: string): string {
  const display = decodeHtml(value);
  return /^£(?:\d+|\d{1,3}(?:,\d{3})+)\.\d{2}$/.test(display)
    ? display.slice(1).replaceAll(",", "")
    : "";
}

function camelPriceComparison(html: string, offer: "amazon" | "new", amount: string) {
  const table = html.match(/<div\b[^>]*class="[^"]*\bcamelegend\b[^"]*"[^>]*>\s*<table\b[^>]*>([\s\S]*?)<\/table>/i)?.[1];
  if (!table) return {};

  const headers = Array.from(table.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi),
    ([, content]) => decodeHtml(content.replace(/<[^>]*>/g, "")));
  const row = Array.from(table.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi))
    .find(([, attrs]) => attributes(attrs).get("data-field") === offer);
  if (!row) return {};

  const cells = Array.from(row[2].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi),
    ([, content]) => trackedGbpAmount(content.replace(/<small\b[^>]*>[\s\S]*?<\/small>/gi, "")));
  const currentColumn = headers.findIndex((header) => /^Current(?:\s*\+)?$/i.test(header));
  if (cells[currentColumn] !== amount) return {};

  return {
    lowest: cells[headers.indexOf("Lowest Ever")] || undefined,
    average: cells[headers.indexOf("Average")] || undefined,
  };
}

async function addAmazonUkPriceHistory(url: URL, result: LinkPreviewResult): Promise<LinkPreviewResult> {
  const historyUrl = amazonUkPriceHistoryUrl(url);
  if (!historyUrl) return result;
  const withHistory = { ...result, historyUrl };
  if (result.price) return withHistory;

  try {
    const response = await fetch(historyUrl, {
      cache: "no-store",
      headers: { Accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(5000),
      redirect: "manual",
    });
    if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) {
      await response.body?.cancel();
      console.warn("CamelCamelCamel price lookup returned HTTP", response.status);
      return { ...withHistory, historyIssue: response.ok ? "page-unreadable" : "request-failed" };
    }

    const html = await readHtml(response);
    const matchesProduct = Array.from(html.matchAll(/<(?:link|meta)\b[^>]*>/gi), ([tag]) => attributes(tag))
      .some((attrs) => (attrs.get("rel") === "canonical" && attrs.get("href") === historyUrl) ||
        (attrs.get("property") === "og:url" && attrs.get("content") === historyUrl));
    if (!matchesProduct) return { ...withHistory, historyIssue: "page-unreadable" };
    const details = pageDetails(html, "uk.camelcamelcamel.com");
    const resultWithTitle = details.title && result.source !== "page"
      ? { ...withHistory, title: details.title.slice(0, 140), source: "page" as const }
      : withHistory;
    const [, rawPrice, seller, checkedOn] = html.match(
      /<span\b[^>]*class="[^"]*\bbgp\b[^"]*"[^>]*>\s*([^<]+)<\/span>\s*<br\s*\/?\s*>\s*<span\b[^>]*class="price-type-label"[^>]*>(Amazon|3rd Party New) Price<\/span>\s*<br\s*\/?\s*>\s*<span\b[^>]*class="pricing-date"[^>]*>as of ([A-Z][a-z]{2} \d{1,2}, \d{4})\b/
    ) || [];
    if (!rawPrice) return { ...resultWithTitle, historyIssue: "no-price" };
    const amount = trackedGbpAmount(rawPrice);
    const checkedAt = Date.parse(`${checkedOn} UTC`);
    const age = Date.now() - checkedAt;
    if (!amount || !Number.isFinite(age) || age < 0) {
      return { ...resultWithTitle, historyIssue: "no-price" };
    }
    return {
      ...resultWithTitle,
      trackedPrice: {
        amount,
        checkedOn,
        seller: seller === "Amazon" ? "Amazon" : "third-party seller",
        recent: age < 7 * 24 * 60 * 60 * 1000 && !html.includes("Price over 7 days old"),
        url: historyUrl,
        ...camelPriceComparison(html, seller === "Amazon" ? "amazon" : "new", amount),
      },
    };
  } catch (error) {
    console.warn("CamelCamelCamel price lookup failed", error instanceof Error ? error.name : "UnknownError");
    return { ...withHistory, historyIssue: "request-failed" };
  }
}

export async function fetchLinkPreview(rawUrl: string): Promise<LinkPreviewResult> {
  const parsed = parseProductUrl(rawUrl);
  if (!parsed) {
    return { url: rawUrl.trim(), title: "", store: "", price: "", priceCurrency: "", source: "unavailable" };
  }

  let current = parsed;
  let fallback = fallbackDetails(parsed);
  const signal = AbortSignal.timeout(5000);
  try {
    for (let hop = 0; hop <= 4 && isStorefrontUrl(current); hop++) {
      const res = await fetch(current, {
        cache: "no-store",
        signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; XmasPresentTracker/1.0)",
          Accept: "text/html,application/xhtml+xml",
        },
        redirect: "manual",
      });

      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const location = res.headers.get("location");
        await res.body?.cancel();
        const next = location ? parseProductUrl(new URL(location, current).href) : null;
        if (!next || !isStorefrontUrl(next)) break;
        current = next;
        const inferred = fallbackDetails(current);
        const title = inferred.title || fallback.title;
        fallback = {
          ...inferred,
          url: parsed.href,
          title,
          source: title ? "link" : "unavailable",
        };
        continue;
      }

      if (!res.ok || !/\b(?:text\/html|application\/xhtml\+xml)\b/i.test(res.headers.get("content-type") || "")) {
        await res.body?.cancel();
        break;
      }
      const details = pageDetails(await readHtml(res), extractDomain(current.href));
      const title = details.title.slice(0, 140);
      return addAmazonUkPriceHistory(current, {
        ...fallback,
        title: title || fallback.title,
        store: (details.store || fallback.store).slice(0, 60),
        price: details.price,
        priceCurrency: details.priceCurrency,
        source: title ? "page" : fallback.source,
      });
    }
  } catch {
    // The pasted link can still be saved when the retailer does not return readable HTML.
  }

  return addAmazonUkPriceHistory(current, fallback);
}
