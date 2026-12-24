import type { ExtraLandlord } from "../shared/landlords.ts";
import type { LandlordAdapter, RawListing } from "./types.ts";
import { assertListPage, loadAllCards, parseMomentumCard, parseTableRow, readDetail, readTable } from "./momentum.ts";

/** Färdig adapter för hyresvärdar med den vanliga portalen, där listan ligger på /ledigt/lagenhet. */
export function portalAdapter(landlord: ExtraLandlord): LandlordAdapter {
  const wanted = (text: string) => !landlord.onlyWithText || text.toLowerCase().includes(landlord.onlyWithText.toLowerCase());
  return {
    id: landlord.id,
    async scrape(ctx) {
      await ctx.page.goto(landlord.listingsUrl, { waitUntil: "domcontentloaded" });
      await assertListPage(ctx);
      const isTable = (await ctx.page.locator("table", { hasText: "Adress" }).count()) > 0;
      const found: RawListing[] = isTable
        ? (await readTable(ctx)).filter((row) => wanted(row.html)).map(parseTableRow)
        : (await loadAllCards(ctx, 30)).filter((card) => wanted(card.lines.join(" "))).map(parseMomentumCard);

      const listings: RawListing[] = [];
      for (const listing of found) {
        const municipality = listing.municipality ?? (listing.area ? null : (landlord.defaultMunicipality ?? null));
        if (!municipality) {
          ctx.log(`Hoppar över ${listing.title}: orten "${listing.area}" finns inte i länets lista`);
          continue;
        }
        const detail = await readDetail(ctx, listing.url, listing.externalId);
        if (!detail.external) listings.push({ ...listing, municipality, applyBy: detail.applyBy });
      }
      ctx.log(`${found.length} annonser, varav ${listings.length} söks direkt i länet`);
      return listings;
    },
  };
}
