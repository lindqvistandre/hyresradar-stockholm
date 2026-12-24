import type { AllocationType, Listing } from "../shared/types.ts";

export type Sort = "nyast" | "hyra" | "rum" | "yta" | "kvmpris";

export interface Filters {
  text: string;
  source: string;
  municipality: string;
  allocation: AllocationType[];
  maxRent: string;
  minRooms: string;
  onlyNew: boolean;
  onlySaved: boolean;
  sort: Sort;
}

export const DEFAULT_FILTERS: Filters = {
  text: "", source: "", municipality: "", allocation: [], maxRent: "", minRooms: "", onlyNew: false, onlySaved: false, sort: "nyast",
};

export function activeCount(f: Filters): number {
  return [f.source, f.municipality, f.allocation.length, f.maxRent, f.minRooms, f.onlyNew, f.onlySaved].filter(Boolean).length;
}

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

export function applyFilters(listings: Listing[], f: Filters, saved: ReadonlySet<string>): Listing[] {
  const words = f.text.toLowerCase().split(/\s+/).filter(Boolean);
  const maxRent = Number(f.maxRent) || Infinity;
  const minRooms = Number(f.minRooms) || 0;
  return listings
    .filter((l) => {
      const haystack = `${l.title} ${l.area} ${l.municipality ?? ""} ${l.sourceName}`.toLowerCase();
      return (
        words.every((word) => haystack.includes(word)) &&
        (!f.source || l.sourceId === f.source) &&
        (!f.municipality || l.municipality === f.municipality) &&
        (f.allocation.length === 0 || f.allocation.includes(l.allocationType)) &&
        (l.rent ?? 0) <= maxRent &&
        (l.rooms ?? Infinity) >= minRooms &&
        (!f.onlyNew || l.isNew) &&
        (!f.onlySaved || saved.has(l.id))
      );
    })
    .sort(SORTERS[f.sort]);
}
