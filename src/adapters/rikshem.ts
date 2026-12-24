import type { LandlordAdapter } from "./types.ts";
import { assertListPage, parseTableRow, readTable } from "./momentum.ts";
import { LANDLORDS } from "../shared/landlords.ts";

/** Orter i länet där Rikshem hyr ut själva. Övriga går via Bostadsförmedlingen. */
const CITIES = { Södertälje: "AREASODERTALJE" };

export const rikshem: LandlordAdapter = {
  id: "rikshem",
  async scrape(ctx) {
    const { page } = ctx;
    const listings = [];
    for (const [city, code] of Object.entries(CITIES)) {
      await page.goto(`${LANDLORDS.rikshem.listingsUrl}?selectedarea=${code}`, { waitUntil: "domcontentloaded" });
      await assertListPage(ctx);
      const rows = await readTable(ctx);
      const wrong = rows.find((row) => !(row.cells["Område"] ?? "").startsWith(city));
      if (wrong) throw new Error(`Ortfiltret slog inte igenom (fick ${wrong.cells["Område"]})`);
      // Teckenförklaringen tar bara med Rikshem Direkt när en sådan annons finns i listan. Symbolen är en nyckel.
      const inLegend = (await page.locator("li.randomsort").count()) > 0;
      const direct = rows.filter((row) => /rikshem[\s_-]*direkt|nyckel|randomsort/i.test(row.html));
      if (inLegend && direct.length === 0) throw new Error("Rikshem Direkt finns i listan men annonserna kunde inte pekas ut");
      ctx.log(`${city}: ${rows.length} annonser, varav ${direct.length} Rikshem Direkt`);
      listings.push(...direct.map(parseTableRow));
    }
    return listings;
  },
};
