import type { Listing, ListingsFile } from "../shared/types.ts";

const escape = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function summary(listing: Listing): string {
  const facts = [
    listing.rent && `${listing.rent.toLocaleString("sv-SE")} kr/mån`,
    listing.rooms && `${String(listing.rooms).replace(".", ",")} rum`,
    listing.sqm && `${String(listing.sqm).replace(".", ",")} m²`,
  ].filter(Boolean);
  return facts.join(", ");
}

export const ALLOCATION_TEXT = {
  "först-till-kvarn": "Först till kvarn",
  lottning: "Lottning",
  "värdens-val": "Värden väljer",
  okänd: "Okänd fördelning",
} as const;

/** RSS med annonser som dykt upp under bevakningen, nyast först. */
export function buildFeed(file: ListingsFile, siteUrl: string): string {
  const items = file.listings
    .filter((listing) => !listing.baseline)
    .slice(0, 60)
    .map(
      (listing) => `    <item>
      <title>${escape(`${listing.title}, ${listing.area}: ${summary(listing)}`)}</title>
      <link>${escape(listing.url)}</link>
      <guid isPermaLink="false">${listing.id}-${listing.firstSeenAt}</guid>
      <pubDate>${new Date(listing.firstSeenAt).toUTCString()}</pubDate>
      <description>${escape(`${listing.sourceName}. ${ALLOCATION_TEXT[listing.allocationType]}.`)}</description>
    </item>`,
    );
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Hyresradar Stockholm</title>
    <link>${escape(siteUrl)}</link>
    <description>Nya hyresrätter i Stockholms län utan kötid</description>
    <language>sv</language>
    <lastBuildDate>${new Date(file.updatedAt).toUTCString()}</lastBuildDate>
${items.join("\n")}
  </channel>
</rss>
`;
}
