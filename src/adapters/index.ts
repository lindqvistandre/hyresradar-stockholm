import { EXTRA_LANDLORDS, type LandlordId } from "../shared/landlords.ts";
import type { LandlordAdapter } from "./types.ts";
import { portalAdapter } from "./portal.ts";
import { edslov } from "./edslov.ts";
import { fahlin } from "./fahlin.ts";
import { hasselbyhem } from "./hasselbyhem.ts";
import { heimstaden } from "./heimstaden.ts";
import { lundbergs } from "./lundbergs.ts";
import { mofab } from "./mofab.ts";
import { rikshem } from "./rikshem.ts";
import { stena } from "./stena.ts";
import { victoriahem } from "./victoriahem.ts";
import { wahlin } from "./wahlin.ts";

/** Typen kräver en adapter för varje värd i src/shared/landlords.ts. */
const BUILT_IN: Record<LandlordId, LandlordAdapter> = {
  wahlin,
  stena,
  heimstaden,
  victoriahem,
  lundbergs,
  hasselbyhem,
  rikshem,
  mofab,
  edslov,
  fahlin,
};

export const ADAPTERS = new Map<string, LandlordAdapter>([
  ...Object.entries(BUILT_IN),
  ...EXTRA_LANDLORDS.map((landlord) => [landlord.id, portalAdapter(landlord)] as const),
]);
