import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { decode, describe, matches } from "../shared/criteria.ts";
import { cleanAddress, isAddress, type RelayMessage } from "../shared/relay.ts";
import type { Listing } from "../shared/types.ts";
import { summary } from "./feed.ts";
import { listingText } from "./telegram.ts";

export interface MailBook {
  /** Adress → bevakningskod. En adress har en bevakning, och en ny ersätter den gamla. */
  subscribers: Record<string, string>;
  /** Id på meddelanden som redan behandlats, med tidpunkt. */
  seen: Record<string, number>;
}
export const emptyBook = (): MailBook => ({ subscribers: {}, seen: {} });

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

const MAX_SUBSCRIBERS = 100;
/** Längre än ntfy behåller meddelanden, så att inget behandlas två gånger. */
const REMEMBER = 48 * 3_600_000;

export const cleanPassword = (password: string) => password.replace(/\s/g, "");
const hmac = (password: string, text: string) => createHmac("sha256", cleanPassword(password)).update(text).digest("base64url");
/** Envägs, så den avslöjar inte applösenordet. */
export const relaySecretOf = (password: string) => hmac(password, "brevlada");
export const leaveTokenOf = (password: string, address: string) => hmac(password, `avsluta:${address}`).slice(0, 24);

// Den som låser upp sidan kan också låsa upp sparade data. Adresserna krypteras därför för sig, med en nyckel bara GitHub har.
const keyOf = (password: string) => Buffer.from(hkdfSync("sha256", cleanPassword(password), "hyresradar", "mejllista", 32));

export function lockBook(book: MailBook, password: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyOf(password), iv);
  // Fyll ut till jämna block, så att storleken inte avslöjar när någon anmäler sig.
  const plain = JSON.stringify(book);
  const body = Buffer.concat([cipher.update(plain.padEnd(Math.ceil(Buffer.byteLength(plain) / 4096) * 4096), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function openBook(data: string, password: string): MailBook {
  const raw = Buffer.from(data, "base64");
  const decipher = createDecipheriv("aes-256-gcm", keyOf(password), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8")) as MailBook;
}

export interface Incoming {
  id: string;
  message: RelayMessage | null;
}

/** För in anmälningar och avanmälningar. Returnerar adresser som ska få en bekräftelse. */
export function applyMail(book: MailBook, incoming: Incoming[], password: string, now: number): string[] {
  const confirm = new Set<string>();
  for (const { id, message } of incoming) {
    if (book.seen[id]) continue;
    book.seen[id] = now;
    if (!message) continue;
    if (message.type === "leave") {
      const address = Object.keys(book.subscribers).find((a) => leaveTokenOf(password, a) === message.token);
      if (address) {
        delete book.subscribers[address];
        confirm.delete(address);
      }
      continue;
    }
    const address = cleanAddress(message.address);
    if (!isAddress(address) || !decode(message.code)) continue;
    if (book.subscribers[address] === message.code) continue;
    if (!(address in book.subscribers) && Object.keys(book.subscribers).length >= MAX_SUBSCRIBERS) continue;
    book.subscribers[address] = message.code;
    confirm.add(address);
  }
  for (const [id, at] of Object.entries(book.seen)) if (now - at > REMEMBER) delete book.seen[id];
  return [...confirm];
}

const footer = (address: string, code: string, password: string, siteUrl: string) =>
  `\n\nDu bevakar: ${describe(decode(code)!)}\nÄndra: ${siteUrl}#notiser\nAvsluta: ${siteUrl}#avsluta=${relaySecretOf(password)}.${leaveTokenOf(password, address)}\n`;

export function welcomeMail(address: string, code: string, password: string, siteUrl: string, listings: Listing[]): Mail {
  const count = listings.filter((l) => matches(l, decode(code)!)).length;
  return {
    to: address,
    subject: "Du får nu mejl från Hyresradar Stockholm",
    text: `Din bevakning är igång. Du får ett mejl när en ny lägenhet matchar.\n\nJust nu finns ${count} som matchar: ${siteUrl}\n\nVar det inte du som anmälde dig? Tryck på Avsluta nedan.${footer(address, code, password, siteUrl)}`,
  };
}

export function mailsFor(book: MailBook, fresh: Listing[], password: string, siteUrl: string): Mail[] {
  // Först till kvarn är mest bråttom.
  const ordered = [...fresh].sort((a, b) => Number(b.allocationType === "först-till-kvarn") - Number(a.allocationType === "först-till-kvarn"));
  return Object.entries(book.subscribers).flatMap(([address, code]) => {
    const criteria = decode(code);
    const hits = criteria ? ordered.filter((l) => matches(l, criteria)) : [];
    const first = hits[0];
    if (!first) return [];
    return {
      to: address,
      subject: hits.length === 1 ? `Ny lägenhet: ${first.title}, ${first.area} (${summary(first)})` : `${hits.length} nya lägenheter utan kötid`,
      text: hits.map(listingText).join("\n\n") + footer(address, code, password, siteUrl),
    };
  });
}

export const transportFor = (user: string, password: string) =>
  nodemailer.createTransport({
    host: process.env.MAIL_HOST || "smtp.gmail.com",
    port: Number(process.env.MAIL_PORT) || 465,
    secure: true,
    auth: { user: user.trim(), pass: cleanPassword(password) },
  });

export function reportMailError(error: { code?: string; responseCode?: number }): void {
  // Loggen är öppen för alla, så skriv aldrig ut adresser eller serverns svar.
  if (error.code === "EAUTH") console.log("::error title=Mejl::Gmail godkände inte inloggningen. Kontrollera MAIL_USER och att MAIL_APP_PASSWORD är ett applösenord.");
  else console.log(`::error title=Mejl::Mejlservern svarade med fel (${error.code ?? "okänt"} ${error.responseCode ?? ""}).`);
}

export async function sendMails(user: string, password: string, mails: Mail[]): Promise<void> {
  if (mails.length === 0) return console.log("Mejl: inget att skicka.");
  const transport = transportFor(user, password);
  let failed = 0;
  for (const mail of mails) {
    await transport.sendMail({ from: `Hyresradar Stockholm <${user.trim()}>`, ...mail }).catch((error) => {
      failed++;
      reportMailError(error);
    });
  }
  transport.close();
  console.log(`Mejl: ${mails.length - failed} skickade, ${failed} misslyckades.`);
  if (failed) process.exitCode = 1;
}
