import type { LandlordAdapter } from "./types.ts";
import { assertListPage, parseTableRow, readTable } from "./momentum.ts";
import { LANDLORDS } from "../shared/landlords.ts";

/** Orter i länet där Rikshem hyr ut själva. Övriga går via Bostadsförmedlingen. */
const CITIES = ["Södertälje"];

export const rikshem: LandlordAdapter = {
  id: "rikshem",
  async scrape(ctx) {
    const { page } = ctx;
    await page.goto(LANDLORDS.rikshem.listingsUrl, { waitUntil: "domcontentloaded" });
    await assertListPage(ctx);
    const listings = [];
    for (const city of CITIES) {
      const select = page.locator("select").filter({ has: page.locator("option", { hasText: city }) }).first();
      await Promise.all([page.waitForLoadState("load"), select.selectOption({ label: city })]);
      await page.waitForTimeout(3000);
      const rows = await readTable(ctx);
      const wrong = rows.find((row) => !(row.cells["Område"] ?? "").startsWith(city));
      if (wrong) throw new Error(`Ortfiltret slog inte igenom (fick ${wrong.cells["Område"]})`);
      const direct = rows.filter((row) => /rikshem[\s_-]*direkt/i.test(row.html));
      ctx.log(`${city}: ${rows.length} annonser, varav ${direct.length} Rikshem Direkt`);
      listings.push(...direct.map(parseTableRow));
    }
    return listings;
  },
};
