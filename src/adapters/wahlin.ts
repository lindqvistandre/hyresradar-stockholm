import type { LandlordAdapter } from "./types.ts";
import { loadAllCards, parseMomentumCard, readDetail } from "./momentum.ts";
import { LANDLORDS } from "../shared/landlords.ts";

export const wahlin: LandlordAdapter = {
  id: "wahlin",
  async scrape(ctx) {
    await ctx.page.goto(LANDLORDS.wahlin.listingsUrl, { waitUntil: "domcontentloaded" });
    const cards = await loadAllCards(ctx, 10);
    const lottery = cards.filter((card) => card.lines.some((line) => /bolotto/i.test(line)));
    ctx.log(`${cards.length} annonser, varav ${lottery.length} Bolotto`);
    const listings = [];
    for (const card of lottery) {
      const listing = parseMomentumCard(card);
      const detail = await readDetail(ctx, listing.url, listing.externalId);
      listings.push({ ...listing, applyBy: detail.applyBy });
    }
    return listings;
  },
};
