/**
 * Brevlåda mellan sidan och GitHub Actions. En statisk sida kan inte spara något själv, så anmälan
 * läggs krypterad hos ntfy.sh, som behåller den i upp till 12 timmar. Nästa kontroll hämtar den.
 * Brevlådans namn och nyckel härleds ur en hemlighet som bara finns på den låsta sidan.
 */
export const RELAY_HOST = "https://ntfy.sh";

export type RelayMessage =
  | { type: "join"; address: string; code: string; at: number }
  | { type: "leave"; token: string; at: number };

const text = new TextEncoder();
const toText = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const toBytes = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));

const digest = async (value: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", text.encode(value)));

export async function topicOf(secret: string): Promise<string> {
  return `hr${[...(await digest(`topic:${secret}`))].slice(0, 20).map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

const keyOf = async (secret: string) => crypto.subtle.importKey("raw", await digest(`key:${secret}`), "AES-GCM", false, ["encrypt", "decrypt"]);

export async function pack(message: RelayMessage, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await keyOf(secret), text.encode(JSON.stringify(message)));
  return `${toText(iv)}.${toText(new Uint8Array(body))}`;
}

/** Returnerar null för allt som inte är ett äkta meddelande från sidan. */
export async function unpack(packed: string, secret: string): Promise<RelayMessage | null> {
  try {
    const [iv, body] = packed.split(".").map(toBytes);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv! }, await keyOf(secret), body!);
    const message = JSON.parse(new TextDecoder().decode(plain)) as Record<string, unknown>;
    if (typeof message.at !== "number") return null;
    if (message.type === "join" && typeof message.address === "string" && typeof message.code === "string") return message as RelayMessage;
    if (message.type === "leave" && typeof message.token === "string") return message as RelayMessage;
    return null;
  } catch {
    return null;
  }
}

export const cleanAddress = (value: string) => value.trim().toLowerCase();
/** Medvetet snäv, så att en adress aldrig kan tolkas som flera mottagare. */
export const isAddress = (value: string) => value.length <= 120 && /^[^\s@,;:<>()"'\\]+@[^\s@,;:<>()"'\\]+\.[a-zåäö0-9-]{2,}$/i.test(value);
