import type { Page } from "playwright";
import type { AllocationType, Listing } from "../shared/types.ts";

/** Det en adapter lämnar ifrån sig. id, tidsstämplar och isNew läggs på centralt. */
export interface RawListing
  extends Pick<Listing, "title" | "area" | "municipality" | "rooms" | "sqm" | "rent" | "availableFrom" | "url"> {
  /** Hyresvärdens eget objektnummer. Måste vara stabilt mellan körningar. */
  externalId: string;
  /** Utelämna för att använda värdens standardvärde i src/shared/landlords.ts. */
  allocationType?: AllocationType;
  applyBy?: string | null;
  features?: string[];
  note?: string | null;
}

/** Uppgifter från en annons detaljsida. Sparas så att sidan bara hämtas en gång. */
export interface Detail {
  external: boolean;
  applyBy: string | null;
  checkedAt: string;
}

export interface AdapterContext {
  page: Page;
  log: (message: string) => void;
  /** Hämtar detaljer ur minnet, eller kör `load` en gång för nya objekt. */
  detail: (externalId: string, load: () => Promise<Omit<Detail, "checkedAt">>) => Promise<Detail>;
}

export interface LandlordAdapter {
  id: string;
  /**
   * Returnera [] bara när sidan säkert laddats och saknar lägenheter.
   * Kasta ett fel om sidan inte känns igen, annars ser alla annonser ut att vara borttagna.
   */
  scrape(ctx: AdapterContext): Promise<RawListing[]>;
}
