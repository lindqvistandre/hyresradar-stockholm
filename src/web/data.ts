import type { ListingsFile } from "../shared/types.ts";
import { open, type Sealed } from "../shared/vault.ts";

const STORE = "nyckel";

/** Nyckeln i en personlig länk står efter #, och den delen skickas aldrig till servern. */
export function keyFromLink(): string | null {
  const match = location.hash.match(/^#nyckel=(.+)$/);
  if (!match) return null;
  // Ta bort nyckeln ur adressfältet, så att den inte följer med i en skärmbild eller en delad länk.
  history.replaceState(null, "", `${location.pathname}${location.search}#lagenheter`);
  try {
    return decodeURIComponent(match[1]!).trim();
  } catch {
    // Nyckeln innehåller ett procenttecken som inte är kodat.
    return match[1]!.trim();
  }
}

/** Länken som släpper in den som öppnar den. */
export const inviteLink = (key: string) => `${location.origin}${location.pathname}#nyckel=${encodeURIComponent(key)}`;

export function rememberedKey(): string | null {
  try {
    return localStorage.getItem(STORE);
  } catch {
    return null;
  }
}

export function rememberKey(key: string | null): void {
  try {
    if (key === null) localStorage.removeItem(STORE);
    else localStorage.setItem(STORE, key);
  } catch {
    // Utan lagring får man ange nyckeln vid varje besök.
  }
}

async function get<T>(name: string): Promise<T> {
  const response = await fetch(`./data/${name}?t=${Date.now()}`, { cache: "no-store" });
  if (!response.ok) throw new Error(String(response.status));
  return (await response.json()) as T;
}

/** Kastar vid nätverksfel. Returnerar "wrong-key" om nyckeln inte passar. */
export async function loadListings(key: string | null): Promise<ListingsFile | "wrong-key"> {
  if (!__LOCKED__) return get<ListingsFile>("listings.json");
  return (key && (await open<ListingsFile>(await get<Sealed>("listings.enc"), key))) || "wrong-key";
}
