import type { Page } from "playwright";

/** Mellanslag inom en rad, inklusive hårda mellanslag som används i svenska tal. */
const SP = "[ \\t\\u00a0\\u202f\\u2009]";

export function clean(text: string): string {
  return text.replace(/[\s\u00a0\u202f\u2009]+/g, " ").trim();
}

export function toNumber(text: string | null | undefined): number | null {
  if (!text) return null;
  const compact = text.replace(/[\s\u00a0\u202f\u2009]/g, "").replace(",", ".");
  const match = compact.match(/^\d+(\.\d+)?/);
  return match ? Number(match[0]) : null;
}

export function parseRent(text: string): number | null {
  const m = text.match(new RegExp(`(\\d{1,3}(?:${SP}\\d{3})+|\\d{4,6})\\s*(?:kr|sek)`, "i"));
  return toNumber(m?.[1]);
}

export function parseSqm(text: string): number | null {
  const m = text.match(/(\d{1,3}(?:[.,]\d+)?)\s*(?:m\s*(?:²|2(?!\d))|kvm)/i);
  return toNumber(m?.[1]);
}

export function parseRooms(text: string): number | null {
  const m = text.match(/(\d(?:[.,]\d)?)\s*(?:rok\b|rum\b|r\.?o\.?k)/i);
  return toNumber(m?.[1]);
}

const MONTHS = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];

/** "1 februari, 2027" och "2027-02-01" blir ISO-datum. Annan text returneras som den är. */
export function parseDate(text: string | null | undefined): string | null {
  if (!text) return null;
  const value = clean(text);
  const iso = value.match(/\d{4}-\d{2}-\d{2}/);
  if (iso) return iso[0];
  const long = value.toLowerCase().match(/(\d{1,2})\s+([a-zåäö]+),?\s+(\d{4})/);
  const month = long ? MONTHS.indexOf(long[2]!) : -1;
  if (long && month >= 0) return `${long[3]}-${String(month + 1).padStart(2, "0")}-${long[1]!.padStart(2, "0")}`;
  return value || null;
}

export interface Card {
  href: string;
  heading: string | null;
  label: string | null;
  lines: string[];
  html: string;
}

/**
 * Hittar annonskort utan att bero på CSS-klasser: utgår från länkarna till annonserna
 * och går uppåt tills texten innehåller både hyra och yta.
 */
export async function extractCards(page: Page, hrefPattern: RegExp, closest?: string): Promise<Card[]> {
  return page.evaluate(
    ({ source, flags, closest }) => {
      const pattern = new RegExp(source, flags);
      const linesOf = (root: Element) => {
        const lines: string[] = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const parent = walker.currentNode.parentElement;
          if (parent && /^(SCRIPT|STYLE|NOSCRIPT)$/.test(parent.tagName)) continue;
          const text = (walker.currentNode.textContent ?? "").replace(/\s+/g, " ").trim();
          if (text) lines.push(text);
        }
        return lines;
      };
      const seen = new Set<string>();
      const cards = [];
      for (const link of document.querySelectorAll<HTMLAnchorElement>("a[href]")) {
        const href = link.href;
        if (!pattern.test(href) || seen.has(href)) continue;
        let node: Element = link;
        if (closest) {
          node = link.closest(closest) ?? link;
        } else {
          for (let step = 0; step < 8; step++) {
            const text = linesOf(node).join(" ");
            if (/\d\s*(kr|sek)/i.test(text) && /\d\s*(m\s*[²2]|kvm)/i.test(text)) break;
            const parent = node.parentElement;
            if (!parent || /^(MAIN|BODY)$/.test(parent.tagName)) break;
            node = parent;
          }
        }
        seen.add(href);
        const heading = node.querySelector("h1,h2,h3,h4,h5");
        cards.push({
          href,
          heading: heading?.textContent?.replace(/\s+/g, " ").trim() ?? null,
          label: link.getAttribute("aria-label") ?? link.getAttribute("title"),
          lines: linesOf(node),
          html: node.outerHTML,
        });
      }
      return cards;
    },
    { source: hrefPattern.source, flags: hrefPattern.flags, closest },
  );
}
