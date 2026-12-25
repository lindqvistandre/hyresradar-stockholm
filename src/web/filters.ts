import { type Criteria, matches } from "../shared/criteria.ts";
import { INNER_CITY, INNER_PARTS } from "../shared/places.ts";
import type { AllocationType, Listing } from "../shared/types.ts";

export type Sort = "nyast" | "hyra" | "rum" | "yta" | "kvmpris";

/** Fälten som de ser ut i formuläret. Tal är text så att ett tomt fält går att skilja från noll. */
export interface Filters {
  text: string;
  sources: string[];
  municipalities: string[];
  allocation: AllocationType[];
  maxRent: string;
  minRooms: string;
  minSqm: string;
  onlyNew: boolean;
  onlySaved: boolean;
  hideApplied: boolean;
  sort: Sort;
}

export const DEFAULT_FILTERS: Filters = {
  text: "", sources: [], municipalities: [], allocation: [], maxRent: "", minRooms: "", minSqm: "", onlyNew: false, onlySaved: false, hideApplied: false, sort: "nyast",
};

export function activeCount(f: Filters): number {
  return [f.sources.length, f.municipalities.length, f.allocation.length, f.maxRent, f.minRooms, f.minSqm, f.onlyNew, f.onlySaved, f.hideApplied].filter(Boolean).length;
}

/**
 * Det senaste valet gäller: hela Stockholm, hela innerstan och en del av innerstan utesluter varandra.
 * Annars skulle "Stockholm" göra att ett val av Södermalm inte märks.
 */
export function pickPlaces(before: string[], next: string[]): string[] {
  const added = next.find((place) => !before.includes(place));
  if (!added) return next;
  const isPart = INNER_PARTS.includes(added);
  const drop = added === "Stockholm" ? [INNER_CITY, ...INNER_PARTS] : added === INNER_CITY ? ["Stockholm", ...INNER_PARTS] : isPart ? ["Stockholm", INNER_CITY] : [];
  return next.filter((place) => !drop.includes(place));
}

const whole = (text: string, max: number) => Math.min(max, Math.max(0, Math.round(Number(text) || 0))) || null;

export const toCriteria = (f: Filters): Criteria => ({
  text: f.text.trim(),
  sources: f.sources,
  municipalities: f.municipalities,
  allocation: f.allocation,
  maxRent: whole(f.maxRent, 999_999),
  minRooms: whole(f.minRooms, 9),
  minSqm: whole(f.minSqm, 999),
});

/** Saknade värden hamnar sist, oavsett riktning. */
const compare = (a: number | null, b: number | null, direction: 1 | -1) =>
  a === null ? (b === null ? 0 : 1) : b === null ? -1 : (a - b) * direction;

const perSqm = (l: Listing) => (l.rent && l.sqm ? l.rent / l.sqm : null);

const SORTERS: Record<Sort, (a: Listing, b: Listing) => number> = {
  nyast: (a, b) => Number(a.baseline) - Number(b.baseline) || b.firstSeenAt.localeCompare(a.firstSeenAt),
  hyra: (a, b) => compare(a.rent, b.rent, 1),
  rum: (a, b) => compare(a.rooms, b.rooms, -1),
  yta: (a, b) => compare(a.sqm, b.sqm, -1),
  kvmpris: (a, b) => compare(perSqm(a), perSqm(b), 1),
};

export function applyFilters(listings: Listing[], f: Filters, saved: ReadonlySet<string>, applied: Record<string, unknown> = {}): Listing[] {
  const criteria = toCriteria(f);
  return listings
    .filter((l) => matches(l, criteria) && (!f.onlyNew || l.isNew) && (!f.onlySaved || saved.has(l.id)) && (!f.hideApplied || !applied[l.id]))
    .sort(SORTERS[f.sort]);
}
