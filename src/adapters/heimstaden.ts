import type { LandlordAdapter, RawListing } from "./types.ts";
import { type Card, clean, extractCards, parseDate, parseRent, parseRooms, parseSqm } from "../scraper/parse.ts";
import { splitPlace } from "../scraper/region.ts";
import { LANDLORDS } from "../shared/landlords.ts";

const LISTING_LINK = /\/se\/sok-lagenhet\/[^/?]+-\d[^/?]*\/?$/;

export function parseHeimstadenCard(card: Card): RawListing {
  const text = card.lines.join("\n");
  const place = card.lines.find((line) => /^\p{Lu}[\p{L}\s-]+ - \p{Lu}[\p{L}\s-]+$/u.test(line)) ?? "";
  return {
    // Adressen slutar med fastighets- och lägenhetsnummer, till exempel ...-1461100-1306/
    externalId: card.href.match(/(\d+-[\dA-Z]+)\/?$/i)?.[1] ?? card.href,
    title: clean(card.heading ?? ""),
    ...splitPlace(place),
    rooms: parseRooms(text),
    sqm: parseSqm(text),
    rent: parseRent(text),
    availableFrom: parseDate(text.match(/Tillgänglig\s+([^\n]+)/)?.[1]),
    features: card.lines.filter((line) => /balkong|uteplats/i.test(line) && line.length < 25),
    url: card.href,
  };
}

export const heimstaden: LandlordAdapter = {
  id: "heimstaden",
  async scrape(ctx) {
    const { page } = ctx;
    await page.goto(LANDLORDS.heimstaden.listingsUrl, { waitUntil: "domcontentloaded" });
    await page.getByText(/matchande lägenhet/i).first().waitFor({ state: "attached" });
    // Räknaren står på 0 tills listan har hämtats.
    await page
      .waitForFunction(() => /[1-9]\d*\s*matchande lägenhet/i.test(document.body.textContent ?? ""), null, { timeout: 25_000 })
      .catch(() => ctx.log("Räknaren stannade på 0"));
    const body = (await page.locator("body").textContent()) ?? "";
    const total = Number(body.match(/(\d+)\s*matchande lägenhet/i)?.[1] ?? Number.NaN);

    // Fler annonser läses in när man skrollar.
    let cards = await extractCards(page, LISTING_LINK);
    for (let i = 0; i < 15 && cards.length < total; i++) {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(1500);
      const next = await extractCards(page, LISTING_LINK);
      if (next.length === cards.length && i > 2) break;
      cards = next;
    }
    if (cards.length === 0 && total !== 0) throw new Error(`Sidan anger ${total} lägenheter men inga kunde läsas`);
    // Sidan kan även innehålla annonser från andra län, så kommunen avgör.
    const listings = cards.map(parseHeimstadenCard).filter((listing) => listing.municipality);
    ctx.log(`${listings.length} annonser i länet, sidan anger ${total}`);
    return listings;
  },
};
