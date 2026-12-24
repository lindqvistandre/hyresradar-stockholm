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
      ctx.log("DEBUG " + (await page.evaluate(() => `${(window as any).OnChange} ## ${(window as any).OnChangeMarketArea} ## ${[...document.querySelectorAll("option")].filter((o) => /dert/.test(o.textContent!)).map((o) => o.outerHTML)}`)));
      await select.selectOption({ label: city });
      await page
        .waitForFunction((name) => {
          const row = document.querySelector('a[href*="detalj/id/"]')?.closest("tr");
          return row?.textContent?.includes(name);
        }, city, { timeout: 20_000 })
        .catch(() => ctx.log(`Listan för ${city} dök inte upp`));
      const rows = await readTable(ctx);
      const wrong = rows.find((row) => !(row.cells["Område"] ?? "").startsWith(city));
      if (wrong) throw new Error(`Ortfiltret slog inte igenom (fick ${wrong.cells["Område"]})`);
      const direct = rows.filter((row) => /rikshem[\s_-]*direkt/i.test(row.html));
      ctx.log(`${city}: ${rows.length} annonser, varav ${direct.length} Rikshem Direkt`);
      ctx.log("DEBUG " + rows.slice(0, 40).map((r) => (r.html.match(/<img[^>]*>|<i [^>]*>|<span class[^>]*>/g) ?? []).join("")).filter((x, i, a) => a.indexOf(x) === i).join("\n").slice(0, 2500) + (await page.locator("body").innerHTML()).match(/.{300}Rikshem Direkt<.{50}/s)?.[0]);
      listings.push(...direct.map(parseTableRow));
    }
    return listings;
  },
};
