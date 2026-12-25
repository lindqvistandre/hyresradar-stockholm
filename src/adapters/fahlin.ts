import type { LandlordAdapter, RawListing } from "./types.ts";
import { clean } from "../scraper/parse.ts";
import { LANDLORDS } from "../shared/landlords.ts";

/** Hemsidan har ingen lista, bara en mening som säger att inget är ledigt. */
export function parseFahlin(pageText: string): RawListing[] {
  const text = clean(pageText);
  const at = text.search(/Bostadssökande/i);
  if (at < 0) throw new Error("Hittar inte rubriken Bostadssökande");
  const section = text.slice(at, at + 1500);
  if (/inga lediga (lägenheter|bostäder)/i.test(section)) return [];
  if (!/lägenhet|bostad|hyresrätt/i.test(section.replace(/Bostadssökande/i, ""))) throw new Error("Känner inte igen texten för bostadssökande");
  return [
    {
      externalId: "hemsidan",
      title: "Något kan vara ledigt",
      area: "Stockholm eller Solna",
      municipality: null,
      rooms: null,
      sqm: null,
      rent: null,
      availableFrom: null,
      note: "Hemsidan skriver inte längre att inget är ledigt. Läs där vad som gäller.",
      url: LANDLORDS.fahlin.listingsUrl,
    },
  ];
}

export const fahlin: LandlordAdapter = {
  id: "fahlin",
  async scrape(ctx) {
    await ctx.page.goto(LANDLORDS.fahlin.listingsUrl, { waitUntil: "domcontentloaded" });
    return parseFahlin(await ctx.page.locator("body").innerText());
  },
};
