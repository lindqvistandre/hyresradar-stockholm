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
    await page.goto(LANDLORDS.rikshem.listingsUrl, { waitUntil: "domcontentloaded" });
    ctx.log("DEBUG " + (await page.evaluate(() => [...document.querySelectorAll("li")].filter((li) => /^\s*Rikshem Direkt\s*$/.test(li.textContent ?? "")).map((li) => li.outerHTML).join(" ## ") + " ROWS " + [...document.querySelectorAll('table img')].map((x) => x.outerHTML).join(" "))).slice(0, 3000));
    for (const [city, code] of Object.entries(CITIES)) {
      await page.goto(`${LANDLORDS.rikshem.listingsUrl}?selectedarea=${code}`, { waitUntil: "domcontentloaded" });
      await assertListPage(ctx);
      const rows = await readTable(ctx);
      const wrong = rows.find((row) => !(row.cells["Område"] ?? "").startsWith(city));
      if (wrong) throw new Error(`Ortfiltret slog inte igenom (fick ${wrong.cells["Område"]})`);
      ctx.log(`${city}: ${rows.length} annonser`);
      listings.push(...rows.filter((row) => /direkt/i.test(row.html)).map(parseTableRow));
    }
    return listings;
  },
};
