import type { LandlordAdapter } from "./types.ts";
import { assertListPage, parseTableRow, readTable } from "./momentum.ts";
import { LANDLORDS } from "../shared/landlords.ts";

export const hasselbyhem: LandlordAdapter = {
  id: "hasselbyhem",
  async scrape(ctx) {
    await ctx.page.goto(LANDLORDS.hasselbyhem.listingsUrl, { waitUntil: "domcontentloaded" });
    await assertListPage(ctx);
    // Hela beståndet ligger i Stockholms stad.
    return (await readTable(ctx)).map((row) => ({ ...parseTableRow(row), municipality: "Stockholm" }));
  },
};
