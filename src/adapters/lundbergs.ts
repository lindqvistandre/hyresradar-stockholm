import type { LandlordAdapter, RawListing } from "./types.ts";
import { type Card, clean, extractCards, parseRent, parseRooms, parseSqm } from "../scraper/parse.ts";

const BASE = "https://www.lundbergsfastigheter.se/lediga-lagenheter";
const LISTING_LINK = /\/lediga-lagenheter\/[^/?]+\/[0-9a-f-]{36}/i;

/** Städer i länet, som de skrivs i webbadressen. */
const CITIES: Record<string, string> = { sodertalje: "Södertälje" };

export function parseLundbergsCard(card: Card): RawListing {
  const text = card.lines.join("\n");
  const [slug, id] = new URL(card.href).pathname.split("/").filter(Boolean).slice(-2);
  const city = CITIES[(slug ?? "").toLowerCase()] ?? null;
  return {
    externalId: id ?? card.href,
    title: clean(card.heading ?? ""),
    area: city ?? "",
    municipality: city,
    rooms: parseRooms(text),
    sqm: parseSqm(text),
    rent: parseRent(text),
    availableFrom: null,
    features: card.lines.filter((line) => /balkong|hiss|renoverad|uteplats/i.test(line) && line.length < 25),
    url: card.href,
  };
}

export const lundbergs: LandlordAdapter = {
  id: "lundbergs",
  async scrape(ctx) {
    const { page } = ctx;
    const listings: RawListing[] = [];
    for (const slug of Object.keys(CITIES)) {
      await page.goto(`${BASE}?stad=${slug}`, { waitUntil: "domcontentloaded" });
      const counter = page.getByText(/^\s*\d+ ledig(a)? lägenhet(er)?\s*$/i).first();
      await counter.waitFor();
      await page.waitForTimeout(1500);
      const total = Number((await counter.innerText()).match(/\d+/)?.[0]);
      // Kakrutan ligger över sidnumren. Neka allt som inte är nödvändigt.
      await page.getByRole("button", { name: /^(Avvisa|Deny)$/ }).click({ timeout: 5000 }).catch(() => undefined);
      const cards = new Map<string, Card>();
      for (let pageNo = 1; pageNo <= 10; pageNo++) {
        for (const card of await extractCards(page, LISTING_LINK)) cards.set(card.href, card);
        if (cards.size >= total) break;
        const next = page.getByRole("navigation", { name: "Paginering" }).getByRole("button", { name: String(pageNo + 1), exact: true });
        if ((await next.count()) === 0) break;
        const firstLink = await page.locator('a[href*="/lediga-lagenheter/"] h3').first().innerText();
        await next.click();
        await page
          .waitForFunction((old) => document.querySelector('a[href*="/lediga-lagenheter/"] h3')?.textContent !== old, firstLink, { timeout: 8000 })
          .catch(() => ctx.log(`Sida ${pageNo + 1} laddades inte`));
      }
      if (cards.size < total) throw new Error(`Läste bara ${cards.size} av ${total} lägenheter`);
      ctx.log(`${CITIES[slug]}: ${cards.size} av ${total} annonser lästa`);
      listings.push(...[...cards.values()].map(parseLundbergsCard).filter((listing) => listing.municipality));
    }
    return listings;
  },
};
