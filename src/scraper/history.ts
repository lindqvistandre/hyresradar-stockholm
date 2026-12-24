import { createHash } from "node:crypto";
import type { Detail, RawListing } from "../adapters/types.ts";
import type { Landlord } from "../shared/landlords.ts";
import type { LastListing, Listing, ListingsFile, Settings, SourceState, SourceStatus } from "../shared/types.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** En annons som försvinner och kommer tillbaka inom den här tiden räknas som samma publicering. */
const SAME_PUBLICATION = 7 * DAY;
const KEEP_REMOVED = 180 * DAY;
const KEEP_DETAILS = 60 * DAY;
const SHOW_REMOVED = 14 * DAY;

interface SourceMemory {
  trackedSince: string | null;
  lastCheckedAt: string | null;
  lastSuccessAt: string | null;
  consecutiveFailures: number;
  status: SourceState;
  error: string | null;
  lastNewListing: LastListing | null;
  /** Sant när förra körningen oväntat gav noll annonser. */
  suspiciousZero: boolean;
}

type StoredListing = Omit<Listing, "isNew">;

/** Höj för att börja om historiken, till exempel om id:n byter betydelse. */
export const HISTORY_VERSION = 2;

export interface History {
  version: number;
  trackingSince: string;
  sources: Record<string, SourceMemory>;
  listings: Record<string, StoredListing>;
  details: Record<string, Detail>;
}

export type ScrapeResult = { ok: true; listings: RawListing[] } | { ok: false; error: string };

export const emptyHistory = (now: Date): History => ({
  version: HISTORY_VERSION,
  trackingSince: now.toISOString(),
  sources: {},
  listings: {},
  details: {},
});

export const listingId = (sourceId: string, externalId: string) =>
  createHash("sha1").update(`${sourceId}:${externalId}`).digest("hex").slice(0, 16);

const age = (now: Date, iso: string) => now.getTime() - Date.parse(iso);

/** För in en körning för en hyresvärd. Returnerar id för annonser som är nya sedan förra körningen. */
export function applyResult(history: History, landlord: Landlord, result: ScrapeResult, now: Date): string[] {
  const at = now.toISOString();
  const source = (history.sources[landlord.id] ??= {
    trackedSince: null,
    lastCheckedAt: null,
    lastSuccessAt: null,
    consecutiveFailures: 0,
    status: "ok",
    error: null,
    lastNewListing: null,
    suspiciousZero: false,
  });
  source.lastCheckedAt = at;

  if (!result.ok) {
    // Behåll tidigare annonser. Ett fel betyder inte att lägenheterna är borta.
    source.consecutiveFailures++;
    source.status = "error";
    source.error = result.error;
    return [];
  }

  const active = Object.values(history.listings).filter((l) => l.sourceId === landlord.id && !l.removedAt);
  if (result.listings.length === 0 && active.length >= 3 && !source.suspiciousZero) {
    source.suspiciousZero = true;
    source.status = "warning";
    source.error = `Listan var oväntat tom. ${active.length} annonser visas kvar tills nästa kontroll bekräftar.`;
    return [];
  }

  const firstRun = source.trackedSince === null;
  source.trackedSince ??= at;
  source.lastSuccessAt = at;
  source.consecutiveFailures = 0;
  source.suspiciousZero = false;

  const unreadable = result.listings.filter((l) => !l.title || l.rent === null);
  source.status = unreadable.length > 0 ? "warning" : "ok";
  source.error = unreadable.length > 0 ? `${unreadable.length} av ${result.listings.length} annonser saknar adress eller hyra.` : null;

  const fresh: string[] = [];
  const seen = new Set<string>();
  for (const { externalId, allocationType, applyBy, features, note, ...rest } of result.listings) {
    const id = listingId(landlord.id, externalId);
    if (seen.has(id)) continue;
    seen.add(id);
    const previous = history.listings[id];
    const continues = previous && (!previous.removedAt || age(now, previous.removedAt) < SAME_PUBLICATION);
    const listing: StoredListing = {
      ...rest,
      title: rest.title || "Adress saknas",
      id,
      sourceId: landlord.id,
      sourceName: landlord.name,
      allocationType: allocationType ?? landlord.allocationType,
      applyBy: applyBy ?? null,
      features: features ?? [],
      note: note ?? null,
      firstSeenAt: continues ? previous.firstSeenAt : at,
      lastSeenAt: at,
      removedAt: null,
      baseline: continues ? previous.baseline : firstRun,
    };
    history.listings[id] = listing;
    if (!continues && !firstRun) {
      fresh.push(id);
      source.lastNewListing = { at, title: listing.title, area: listing.area, url: listing.url };
    }
  }
  for (const listing of active) if (!seen.has(listing.id)) history.listings[listing.id]!.removedAt = at;
  return fresh;
}

export function prune(history: History, now: Date): void {
  for (const [id, listing] of Object.entries(history.listings)) {
    if (listing.removedAt && age(now, listing.removedAt) > KEEP_REMOVED) delete history.listings[id];
  }
  for (const [id, detail] of Object.entries(history.details)) {
    if (age(now, detail.checkedAt) > KEEP_DETAILS) delete history.details[id];
  }
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export function toPublicFile(history: History, landlords: Landlord[], settings: Settings, now: Date, telegramBot: string | null = null): ListingsFile {
  const disabled = new Set(settings.disabledSources);
  const publish = (listing: StoredListing): Listing => ({
    ...listing,
    isNew: !listing.baseline && !listing.removedAt && age(now, listing.firstSeenAt) < settings.newForHours * HOUR,
  });
  const all = Object.values(history.listings).filter((l) => !disabled.has(l.sourceId));

  const sources = landlords.map((landlord): SourceStatus => {
    const memory = history.sources[landlord.id];
    const own = all.filter((l) => l.sourceId === landlord.id);
    const watched = own.filter((l) => !l.baseline);
    const online = watched.filter((l) => l.removedAt).map((l) => (Date.parse(l.removedAt!) - Date.parse(l.firstSeenAt)) / DAY);
    const mid = median(online);
    return {
      id: landlord.id,
      name: landlord.name,
      status: disabled.has(landlord.id) ? "disabled" : (memory?.status ?? "warning"),
      count: own.filter((l) => !l.removedAt).length,
      error: memory?.error ?? null,
      lastCheckedAt: memory?.lastCheckedAt ?? null,
      lastSuccessAt: memory?.lastSuccessAt ?? null,
      trackedSince: memory?.trackedSince ?? null,
      consecutiveFailures: memory?.consecutiveFailures ?? 0,
      lastNewListing: memory?.lastNewListing ?? null,
      newLast7Days: watched.filter((l) => age(now, l.firstSeenAt) < 7 * DAY).length,
      newLast30Days: watched.filter((l) => age(now, l.firstSeenAt) < 30 * DAY).length,
      medianDaysOnline: mid === null ? null : Math.round(mid * 10) / 10,
    };
  });

  return {
    schemaVersion: 1,
    updatedAt: now.toISOString(),
    trackingSince: history.trackingSince,
    settings,
    telegramBot,
    telegramAccess: null,
    mailRelay: null,
    sources,
    listings: all.filter((l) => !l.removedAt).map(publish).sort((a, b) => b.firstSeenAt.localeCompare(a.firstSeenAt)),
    recentlyRemoved: all
      .filter((l) => l.removedAt && age(now, l.removedAt) < SHOW_REMOVED)
      .map(publish)
      .sort((a, b) => b.removedAt!.localeCompare(a.removedAt!)),
  };
}
