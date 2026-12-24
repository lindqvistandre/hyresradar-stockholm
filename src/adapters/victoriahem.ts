import type { LandlordAdapter } from "./types.ts";
import { assertListPage, loadAllCards, parseMomentumCard, readDetail } from "./momentum.ts";
import { LANDLORDS } from "../shared/landlords.ts";

/** Orter i Stockholms län, som de heter i Victoriahems filter. */
const PLACES = [
  "Alby", "Brandbergen", "Husby", "Jordbro", "Järna", "Märsta", "Nynäshamn", "Rinkeby", "Sollentuna",
  "Södertälje", "Tensta", "Visättra", "Vårby",
];

export const victoriahem: LandlordAdapter = {
  id: "victoriahem",
  async scrape(ctx) {
    const { page } = ctx;
    await page.goto(`${LANDLORDS.victoriahem.listingsUrl}?filter=1`, { waitUntil: "domcontentloaded" });
    await assertListPage(ctx);
    // Filtret är vanliga formulärfält. Läs deras namn och värden och bygg adressen själva.
    const options = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].map((input) => ({
        label: (input.labels?.[0]?.textContent ?? input.getAttribute("aria-label") ?? "").trim(),
        name: input.name,
        value: input.value,
      })),
    );
    const wanted = options.filter((option) => PLACES.includes(option.label) && option.name && option.value);
    ctx.log("DEBUG " + JSON.stringify(options.slice(0, 5)) + await page.evaluate(() => document.querySelector('input[type="checkbox"][id]')?.closest("form")?.outerHTML.replace(/\s+/g, " ").slice(0, 200) + " ... " + [...document.querySelectorAll("label")].find((l) => /Södertälje/.test(l.textContent ?? ""))?.parentElement?.parentElement?.outerHTML.replace(/\s+/g, " ").slice(0, 900)));
    if (wanted.length === 0) throw new Error("Ortfiltret kunde inte läsas");

    const listings = [];
    let queued = 0;
    const url = new URL(page.url());
    for (const option of wanted) url.searchParams.append(option.name, option.value);
    await page.goto(url.href, { waitUntil: "domcontentloaded" });
    for (const card of await loadAllCards(ctx, 30)) {
      const listing = parseMomentumCard(card);
      if (!listing.municipality) continue;
      const detail = await readDetail(ctx, listing.url, listing.externalId);
      if (detail.external) queued++;
      else listings.push({ ...listing, applyBy: detail.applyBy });
    }
    ctx.log(`${listings.length} söks direkt, ${queued} går via extern kö och hoppas över`);
    return listings;
  },
};
