import type { AllocationType, Listing } from "./types.ts";
import { ALL_LANDLORDS } from "./landlords.ts";
import { inPlaces, partOf, PLACE_CHOICES } from "./places.ts";

/** Det en sökande vill ha. Används av filtren på sidan och av notiserna, så att de alltid ger samma svar. */
export interface Criteria {
  /** Fritext på adress och område. Komma betyder "eller". */
  text: string;
  sources: string[];
  /** Kommuner och delar av innerstaden, ur PLACE_CHOICES. Det räcker att en stämmer. */
  municipalities: string[];
  allocation: AllocationType[];
  maxRent: number | null;
  minRooms: number | null;
  minSqm: number | null;
}

export const NO_CRITERIA: Criteria = { text: "", sources: [], municipalities: [], allocation: [], maxRent: null, minRooms: null, minSqm: null };

/** Den som söker på "Hornstull" ska även se annonser där värden bara skrivit "Södermalm". */
function isWiderArea(l: Listing, term: string): boolean {
  const part = partOf(term);
  return part !== null && l.municipality === "Stockholm" && l.area.toLowerCase() === part.toLowerCase();
}

/** Uppgifter som saknas i annonsen räknas som en träff, så att ingen lägenhet missas. */
export function matches(l: Listing, c: Criteria): boolean {
  const haystack = `${l.title} ${l.area} ${l.municipality ?? ""} ${l.sourceName}`.toLowerCase();
  const alternatives = c.text.toLowerCase().split(",").map((part) => part.trim()).filter(Boolean);
  return (
    (alternatives.length === 0 || alternatives.some((part) => part.split(/\s+/).every((word) => haystack.includes(word)) || isWiderArea(l, part))) &&
    (c.sources.length === 0 || c.sources.includes(l.sourceId)) &&
    inPlaces(l, c.municipalities) &&
    (c.allocation.length === 0 || c.allocation.includes(l.allocationType)) &&
    (c.maxRent === null || l.rent === null || l.rent <= c.maxRent) &&
    (c.minRooms === null || l.rooms === null || l.rooms >= c.minRooms) &&
    (c.minSqm === null || l.sqm === null || l.sqm >= c.minSqm)
  );
}

export const ALLOCATIONS: AllocationType[] = ["först-till-kvarn", "lottning", "värdens-val"];

export const ALLOCATION_LABEL: Record<AllocationType, string> = {
  "först-till-kvarn": "Först till kvarn",
  lottning: "Lottning",
  "värdens-val": "Värden väljer",
  okänd: "Okänd fördelning",
};

export function describe(c: Criteria): string {
  const parts = [
    c.text && `sökord ${c.text}`,
    c.municipalities.length > 0 && c.municipalities.join(", "),
    c.sources.length > 0 && c.sources.map((id) => ALL_LANDLORDS.find((l) => l.id === id)?.name ?? id).join(", "),
    c.allocation.length > 0 && c.allocation.map((a) => ALLOCATION_LABEL[a].toLowerCase()).join(" eller "),
    c.maxRent !== null && `högst ${c.maxRent.toLocaleString("sv-SE")} kr`,
    c.minRooms !== null && `minst ${c.minRooms} rum`,
    c.minSqm !== null && `minst ${c.minSqm} m²`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join("; ") : "alla lägenheter";
}

/** Telegram tillåter högst 64 tecken i en startlänk, och bara A-Z, a-z, 0-9, _ och -. */
export const MAX_CODE = 64;

const toBase64Url = (text: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(text))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromBase64Url = (code: string) =>
  new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(atob(code.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

const mask = <T>(all: readonly T[], chosen: readonly T[]) => all.reduce((sum, item, i) => sum + (chosen.includes(item) ? 2 ** i : 0), 0);
const unmask = <T>(all: readonly T[], value: number) => all.filter((_, i) => Math.floor(value / 2 ** i) % 2 === 1);

/** Gör om kriterierna till en kort kod: version, fördelning, hyra, rum, yta, platser, hyresvärdar, sökord. */
export function encode(c: Criteria): string {
  const codes = c.sources.map((id) => ALL_LANDLORDS.find((l) => l.id === id)?.code ?? "").join("");
  return [
    "1",
    mask(ALLOCATIONS, c.allocation),
    (c.maxRent ?? 0).toString(36),
    c.minRooms ?? 0,
    (c.minSqm ?? 0).toString(36),
    mask(PLACE_CHOICES, c.municipalities).toString(36),
    codes,
    toBase64Url(c.text.trim()),
  ].join("-");
}

/** Returnerar null om koden är trasig. Koden kommer utifrån, så lita inte på den. */
export function decode(code: string): Criteria | null {
  const m = code.match(/^1-([0-7])-([0-9a-z]{1,4})-(\d)-([0-9a-z]{1,2})-([0-9a-z]{1,8})-((?:[a-z0-9]{2})*)-([A-Za-z0-9_-]*)$/);
  if (!m || code.length > MAX_CODE) return null;
  const [, allocation, rent, minRooms, sqm, places, codes, text] = m as unknown as string[];
  try {
    const sources = (codes!.match(/../g) ?? []).flatMap((two) => ALL_LANDLORDS.find((l) => l.code === two)?.id ?? []);
    // En värd som tagits bort får inte göra bevakningen bredare än den var.
    if (codes && sources.length === 0) return null;
    return {
      allocation: unmask(ALLOCATIONS, Number(allocation)),
      maxRent: parseInt(rent!, 36) || null,
      minRooms: Number(minRooms) || null,
      minSqm: parseInt(sqm!, 36) || null,
      municipalities: unmask(PLACE_CHOICES, parseInt(places!, 36)),
      sources,
      text: fromBase64Url(text!).replace(/[\u0000-\u001f]/g, ""),
    };
  } catch {
    return null;
  }
}
