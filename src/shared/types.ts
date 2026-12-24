export type AllocationType = "först-till-kvarn" | "lottning" | "värdens-val" | "okänd";

export interface Listing {
  id: string;
  sourceId: string;
  sourceName: string;
  allocationType: AllocationType;
  title: string;
  /** Stadsdel eller ort, som hyresvärden skriver den. */
  area: string;
  municipality: string | null;
  rooms: number | null;
  sqm: number | null;
  rent: number | null;
  /** Inflyttning. ISO-datum när det går att tolka, annars hyresvärdens text. */
  availableFrom: string | null;
  /** Sista anmälningsdag, om hyresvärden anger den. */
  applyBy: string | null;
  features: string[];
  /** Något den sökande bör känna till om just den här annonsen. */
  note: string | null;
  url: string;
  firstSeenAt: string;
  lastSeenAt: string;
  removedAt: string | null;
  /** Fanns redan när bevakningen av värden började, så publiceringsdagen är okänd. */
  baseline: boolean;
  isNew: boolean;
}

export type SourceState = "ok" | "warning" | "error" | "disabled";

export interface LastListing {
  at: string;
  title: string;
  area: string;
  url: string;
}

export interface SourceStatus {
  id: string;
  name: string;
  status: SourceState;
  count: number;
  error: string | null;
  lastCheckedAt: string | null;
  lastSuccessAt: string | null;
  trackedSince: string | null;
  consecutiveFailures: number;
  /** Senaste annons som dök upp medan vi bevakade. null = ingen ny än. */
  lastNewListing: LastListing | null;
  newLast7Days: number;
  newLast30Days: number;
  /** Median, i dagar, för annonser vi sett både komma och försvinna. */
  medianDaysOnline: number | null;
}

export interface ListingsFile {
  schemaVersion: 1;
  updatedAt: string;
  trackingSince: string;
  settings: Settings;
  /** Namnet på Telegram-boten, eller null om den inte är påslagen. */
  telegramBot: string | null;
  /** Följer med i Telegram-länken när sidan är låst, så att bara den som kommit in kan prenumerera. */
  telegramAccess: string | null;
  /** Hemligheten till brevlådan för mejlanmälan, eller null om mejl inte är påslaget. */
  mailRelay: string | null;
  sources: SourceStatus[];
  listings: Listing[];
  recentlyRemoved: Listing[];
}

export interface Settings {
  /** Sant: sidan är låst och kräver en nyckel ur SITE_KEYS. */
  private: boolean;
  dayIntervalMinutes: number;
  nightIntervalMinutes: number;
  dayStartsAtHour: number;
  dayEndsAtHour: number;
  newForHours: number;
  disabledSources: string[];
}
