import type { LandlordAdapter } from "./types.ts";
import { clean, parseRent, parseRooms, parseSqm } from "../scraper/parse.ts";
import { LANDLORDS } from "../shared/landlords.ts";

export const mofab: LandlordAdapter = {
  id: "mofab",
  async scrape(ctx) {
    await ctx.page.goto(LANDLORDS.mofab.listingsUrl, { waitUntil: "domcontentloaded" });
    // Sidan har rubriken LEDIGA LÄGENHETER, följd av annonser, följd av LEDIGA LOKALER.
    const section = await ctx.page.evaluate(() => {
      const headings = [...document.querySelectorAll("h1,h2,h3,h4")];
      const start = headings.find((h) => /lediga lägenheter/i.test(h.textContent ?? ""));
      if (!start) return null;
      const end = headings.find((h) => /lediga lokaler/i.test(h.textContent ?? "") && start.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING);
      const range = document.createRange();
      range.setStartAfter(start);
      if (end) range.setEndBefore(end);
      else range.setEndAfter(document.querySelector("article") ?? document.body);
      const byHref = new Map<string, string[]>();
      for (const link of document.querySelectorAll<HTMLAnchorElement>("article a[href]")) {
        if (!range.intersectsNode(link) || !/mofab\.se\/.+/.test(link.href)) continue;
        byHref.set(link.href, [...(byHref.get(link.href) ?? []), (link.textContent ?? "").trim()]);
      }
      return { text: range.toString(), links: [...byHref].map(([href, lines]) => ({ href, lines: lines.filter(Boolean) })) };
    });
    if (!section) throw new Error("Hittar inte rubriken för lediga lägenheter");
    if (section.links.length === 0 && !/inga lediga/i.test(section.text)) throw new Error("Känner inte igen listan med lediga lägenheter");
    return section.links
      .filter((link) => link.lines.length > 0 && !/ume[aå]/i.test(link.href + link.lines.join(" ")))
      .map((link) => {
        const text = link.lines.join("\n");
        return {
          externalId: new URL(link.href).pathname,
          title: clean(link.lines[0]!),
          area: "Stockholm",
          municipality: "Stockholm",
          rooms: parseRooms(text),
          sqm: parseSqm(text),
          rent: parseRent(text),
          availableFrom: null,
          url: link.href,
        };
      });
  },
};
