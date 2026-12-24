/**
 * Låst innehåll. Varje person har en egen nyckel, så en kan tas bort utan att de andra behöver byta.
 * Innehållet krypteras med en slumpad datanyckel, och datanyckeln låses en gång per person.
 * Samma kod körs i GitHub Actions och i webbläsaren.
 */
export interface Sealed {
  v: 1;
  salt: string;
  iterations: number;
  keys: { iv: string; data: string }[];
  iv: string;
  data: string;
}

const ITERATIONS = 600_000;
/** Filen kan laddas ner av vem som helst och provas i lugn och ro, så korta nycklar duger inte. */
export const MIN_KEY = 16;

type Bytes = Uint8Array<ArrayBuffer>;

const toText = (bytes: Uint8Array) => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};
const toBytes = (text: string): Bytes => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const random = (size: number): Bytes => crypto.getRandomValues(new Uint8Array(size));

async function derive(key: string, salt: Bytes, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(key.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

const importData = (raw: Bytes) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);

async function lock(key: CryptoKey, bytes: Bytes) {
  const iv = random(12);
  return { iv: toText(iv), data: toText(new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes))) };
}

async function unlock(key: CryptoKey, box: { iv: string; data: string }): Promise<Bytes | null> {
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: toBytes(box.iv) }, key, toBytes(box.data)));
  } catch {
    return null;
  }
}

export async function seal(content: unknown, keys: string[]): Promise<Sealed> {
  if (keys.length === 0) throw new Error("Minst en nyckel krävs");
  const salt = random(16);
  const dataKey = random(32);
  const locks = [];
  for (const key of keys) locks.push(await lock(await derive(key, salt, ITERATIONS), dataKey));
  const body = await lock(await importData(dataKey), new TextEncoder().encode(JSON.stringify(content)));
  return { v: 1, salt: toText(salt), iterations: ITERATIONS, keys: locks, ...body };
}

/** Returnerar null om nyckeln inte passar. */
export async function open<T>(sealed: Sealed, key: string): Promise<T | null> {
  const derived = await derive(key, toBytes(sealed.salt), sealed.iterations);
  for (const box of sealed.keys) {
    const dataKey = await unlock(derived, box);
    const body = dataKey && (await unlock(await importData(dataKey), sealed));
    if (body) return JSON.parse(new TextDecoder().decode(body)) as T;
  }
  return null;
}

/**
 * En person per rad: namn och nyckel, skilda med mellanslag, kolon eller likhetstecken.
 * Namnet är bara en minnesanteckning. Problemen beskrivs utan att avslöja något om nyckeln.
 */
export function parseKeys(text: string): { keys: string[]; problems: string[] } {
  const keys = new Set<string>();
  const problems: string[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const words = line.trim().split(/\s+/);
    const last = words.at(-1)!;
    if (!last) return;
    // "Namn=nyckel" utan mellanslag går inte att skilja från en nyckel med likhetstecken, så båda tolkningarna gäller.
    const joined = words.length === 1 ? last.match(/^[\p{L}\d]{1,30}[:=](.+)$/u)?.[1] : undefined;
    const valid = [last, joined].filter((key): key is string => key !== undefined && key.length >= MIN_KEY);
    if (joined !== undefined && joined.length < MIN_KEY) valid.length = 0;
    if (valid.length === 0) problems.push(`Rad ${i + 1}: nyckeln är för kort. Den måste ha minst ${MIN_KEY} tecken och får inte innehålla mellanslag.`);
    for (const key of valid) keys.add(key.normalize("NFC"));
  });
  return { keys: [...keys], problems };
}
