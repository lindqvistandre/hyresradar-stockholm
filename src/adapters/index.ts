import type { LandlordId } from "../shared/landlords.ts";
import type { LandlordAdapter } from "./types.ts";
import { hasselbyhem } from "./hasselbyhem.ts";
import { heimstaden } from "./heimstaden.ts";
import { lundbergs } from "./lundbergs.ts";
import { mofab } from "./mofab.ts";
import { rikshem } from "./rikshem.ts";
import { stena } from "./stena.ts";
import { victoriahem } from "./victoriahem.ts";
import { wahlin } from "./wahlin.ts";

/** Typen kräver en adapter för varje värd i src/shared/landlords.ts. */
export const ADAPTERS: Record<LandlordId, LandlordAdapter> = {
  wahlin,
  stena,
  heimstaden,
  victoriahem,
  lundbergs,
  hasselbyhem,
  rikshem,
  mofab,
};
