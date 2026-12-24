import type { LandlordAdapter, RawListing } from "./types.ts";
import { type Card, clean, extractCards, parseDate, parseRent, parseRooms, parseSqm } from "../scraper/parse.ts";
import { municipalityOf } from "../scraper/region.ts";
import { LANDLORDS } from "../shared/landlords.ts";

const LISTING_LINK = /ledigt-att-hyra\?url=.*objekt/;

export const isFirstCome = (card: Card) => /Först till kvarn/i.test(`${card.label ?? ""} ${card.lines.join(" ")}`);

export function parseStenaCard(card: Card): RawListing {
  const lines = card.lines.map(clean);
  const text = lines.join("\n");
  // Gatuadressen är raden som slutar på ett husnummer, och orten står precis före.
  const at = lines.findIndex((line) => /^\p{Lu}[\p{L}\s.:'-]+\s\d+\s?\p{L}?$/u.test(line));
  const title = lines[at] ?? "";
  const area = lines.slice(0, Math.max(at, 0)).reverse().find((line) => /^\p{Lu}[\p{L}\s-]+$/u.test(line) && !/kvarn|rok/i.test(line)) ?? "";
  return {
    externalId: decodeURIComponent(card.href).split("/").at(-1) ?? card.href,
    title,
    area,
    municipality: municipalityOf(area),
    rooms: parseRooms(text),
    sqm: parseSqm(text),
    rent: parseRent(text),
    availableFrom: parseDate(text.match(/\d{4}-\d{2}-\d{2}/)?.[0]),
    url: card.href,
  };
}

export const stena: LandlordAdapter = {
  id: "stena",
  async scrape(ctx) {
    const { page } = ctx;
    const cards = new Map<string, Card>();
    for (let pageNo = 0; pageNo < 10; pageNo++) {
      const url = new URL(LANDLORDS.stena.listingsUrl);
      url.searchParams.set("page", String(pageNo));
      await page.goto(url.href, { waitUntil: "domcontentloaded" });
      await page.getByText(/Ledigt att hyra/i).first().waitFor({ state: "attached" });
      await page.waitForFunction(() => document.querySelector('a[href*="objekt"]'), null, { timeout: 10_000 }).catch(() => null);
      const before = cards.size;
      for (const card of await extractCards(page, LISTING_LINK)) cards.set(card.href, card);
      if (cards.size === before) break;
    }
    if (cards.size === 0) {
      const text = clean(await page.locator("main").innerText());
      if (!/(^|\D)0\s*Ledigt att hyra|inga|hittade inte/i.test(text)) throw new Error("Listan visades inte");
    }
    const firstCome = [...cards.values()].filter(isFirstCome);
    ctx.log(`${cards.size} annonser, varav ${firstCome.length} först till kvarn`);
    return firstCome.map(parseStenaCard);
  },
};
