import type { AdapterContext, Detail, RawListing } from "./types.ts";
import { type Card, clean, extractCards, parseDate, parseRent, parseRooms, parseSqm, toNumber } from "../scraper/parse.ts";
import { splitPlace } from "../scraper/region.ts";

/**
 * Flera hyresvärdar kör samma portal (adresser på formen /ledigt/lagenhet och /ledigt/detalj/id/...).
 * Den finns i två utföranden: nya med kort och äldre med tabell.
 */
export const DETAIL_LINK = /\/ledigt\/detalj\/id\/[^/?#]+$/;

export const externalIdOf = (href: string) => decodeURIComponent(href.split("/").at(-1) ?? href);

export function parseMomentumCard(card: Card): RawListing {
  const text = card.lines.join("\n");
  const title = card.heading ?? card.lines[0] ?? "";
  // Orten står på raden direkt efter "3 rum och kök".
  const roomsAt = card.lines.findIndex((line) => /\d\s*rum/i.test(line));
  const place = card.lines.slice(roomsAt + 1).find((line) => /^[A-ZÅÄÖ][\p{L}\s-]+$/u.test(line) && line !== title) ?? "";
  return {
    externalId: externalIdOf(card.href),
    title: clean(title),
    ...splitPlace(place),
    rooms: parseRooms(text),
    sqm: parseSqm(text),
    rent: parseRent(text),
    availableFrom: parseDate(text.match(/Tillgänglig fr\.o\.m\.?\s*([^\n]+)/i)?.[1]),
    url: card.href,
  };
}

export interface TableRow {
  href: string;
  title: string;
  cells: Record<string, string>;
  html: string;
}

/** Läser den äldre tabellvyn. Kolumnerna hittas via rubrikerna, så ordningen får ändras. */
export async function readTable(ctx: AdapterContext): Promise<TableRow[]> {
  return ctx.page.evaluate(() => {
    const text = (el: Element | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
    const table = [...document.querySelectorAll("table")].find((t) => /Adress/.test(text(t.rows[0])) && /Hyra/.test(text(t.rows[0])));
    if (!table) return [];
    const headers = [...table.rows[0]!.cells].map(text);
    return [...table.rows].flatMap((row) => {
      const link = row.querySelector<HTMLAnchorElement>('a[href*="detalj/id/"]');
      if (!link) return [];
      const cells = Object.fromEntries([...row.cells].map((cell, i) => [headers[i] || `kolumn${i}`, text(cell)]));
      return [{ href: link.href, title: text(link), cells, html: row.outerHTML }];
    });
  });
}

export function parseTableRow(row: TableRow): RawListing {
  return {
    externalId: externalIdOf(row.href),
    title: row.title,
    ...splitPlace(row.cells["Område"] ?? ""),
    rooms: toNumber(row.cells["Rum"]),
    sqm: toNumber(row.cells["Storlek"]),
    rent: toNumber(row.cells["Hyra"]),
    availableFrom: parseDate(row.cells["Tillgänglig"] ?? row.cells["Tillträde"]),
    url: row.href,
  };
}

/** Kastar om sidan inte är den lista vi väntar oss. */
export async function assertListPage(ctx: AdapterContext): Promise<string> {
  const text = await ctx.page.locator("body").innerText();
  if (!/Lediga lägenheter/i.test(text)) throw new Error("Känner inte igen sidan med lediga lägenheter");
  return text;
}

/** Antal träffar enligt sidan själv, för att upptäcka om vi missar annonser. */
export function statedCount(text: string): number | null {
  return toNumber(text.match(/(\d[\d \u00a0]*)\s*träff/i)?.[1]);
}

export async function loadAllCards(ctx: AdapterContext, maxPages: number): Promise<Card[]> {
  const cards = new Map<string, Card>();
  let stated: number | null = null;
  for (let pageNo = 0; pageNo < maxPages; pageNo++) {
    const text = await assertListPage(ctx);
    const before = cards.size;
    for (const card of await extractCards(ctx.page, DETAIL_LINK)) cards.set(card.href, card);
    const total = statedCount(text);
    stated = total;
    if (total === null && cards.size === 0) throw new Error("Hittar varken annonser eller antal träffar på sidan");
    if (total !== null && total > 0 && cards.size === 0) throw new Error(`Sidan anger ${total} träffar men inga annonser kunde läsas`);
    if (total === null || cards.size >= total || cards.size === before) break;
    const more = await ctx.page.locator('a[href*="page="]', { hasText: /hämta fler/i }).first().getAttribute("href", { timeout: 2000 }).catch(() => null);
    if (!more) break;
    await ctx.page.goto(new URL(more, ctx.page.url()).href, { waitUntil: "domcontentloaded" });
  }
  if (stated !== null && cards.size < stated) throw new Error(`Läste bara ${cards.size} av ${stated} annonser`);
  return [...cards.values()];
}

/** Läser om lägenheten söks direkt hos värden eller via en extern kö, och sista anmälningsdag. */
export function readDetail(ctx: AdapterContext, url: string, externalId: string): Promise<Detail> {
  return ctx.detail(externalId, async () => {
    await ctx.page.goto(url, { waitUntil: "domcontentloaded" });
    const text = clean(await ctx.page.locator("body").innerText());
    if (!/Anmäl intresse|Objektnr/i.test(text)) throw new Error("Känner inte igen annonsens detaljsida");
    return {
      external: /via extern förmedling/i.test(text),
      applyBy: text.match(/Publicerad till\s*(\d{4}-\d{2}-\d{2})/i)?.[1] ?? null,
    };
  });
}
