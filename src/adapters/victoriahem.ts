import type { LandlordAdapter, RawListing } from "./types.ts";
import type { Card } from "../scraper/parse.ts";
import { assertListPage, loadAllCards, parseMomentumCard, readDetail } from "./momentum.ts";
import { LANDLORDS } from "../shared/landlords.ts";

/** Orter i Stockholms län, som de heter i Victoriahems filter. */
const PLACES = [
  "Alby", "Brandbergen", "Husby", "Jordbro", "Järna", "Märsta", "Nynäshamn", "Rinkeby", "Sollentuna",
  "Södertälje", "Tensta", "Visättra", "Vårby",
];

/** Bolagets policy säger att Stockholm förmedlas via kö, men annonserna där har egen anmälan. */
const OUTSIDE_STOCKHOLM_POLICY = ["Södertälje", "Nynäshamn"];
const NOTE = "Victoriahem skriver att lägenheter i Stockholm normalt går via Bostadsförmedlingen. Den här har egen intresseanmälan, men kontrollera vad som gäller.";

export const victoriahem: LandlordAdapter = {
  id: "victoriahem",
  async scrape(ctx) {
    const { page } = ctx;
    await page.goto(`${LANDLORDS.victoriahem.listingsUrl}?filter=1`, { waitUntil: "domcontentloaded" });
    await assertListPage(ctx);
    // Varje ort är en kryssruta som bär adressen till sin filtrerade lista.
    const options = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLInputElement>('input[type="checkbox"][data-href]')].map((input) => ({
        label: (input.labels?.[0]?.textContent ?? "").trim(),
        href: input.dataset.href!,
      })),
    );
    const wanted = options.filter((option) => PLACES.includes(option.label));
    if (wanted.length === 0) throw new Error("Ortfiltret kunde inte läsas");

    const base = page.url();
    const cards = new Map<string, Card>();
    for (const option of wanted) {
      await page.goto(new URL(option.href, base).href, { waitUntil: "domcontentloaded" });
      const found = await loadAllCards(ctx, 25);
      ctx.log(`${option.label}: ${found.length} annonser`);
      for (const card of found) cards.set(card.href, card);
    }

    const listings: RawListing[] = [];
    let queued = 0;
    for (const card of cards.values()) {
      const listing = parseMomentumCard(card);
      if (!listing.municipality) continue;
      const detail = await readDetail(ctx, listing.url, listing.externalId);
      if (detail.external) queued++;
      else listings.push({ ...listing, applyBy: detail.applyBy, note: OUTSIDE_STOCKHOLM_POLICY.includes(listing.municipality) ? null : NOTE });
    }
    ctx.log(`${listings.length} söks direkt, ${queued} går via extern kö och hoppas över`);
    return listings;
  },
};
