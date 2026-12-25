import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { decode, describe, matches } from "../shared/criteria.ts";
import { cleanAddress, isAddress, type RelayMessage } from "../shared/relay.ts";
import type { Listing } from "../shared/types.ts";
import { cleanFollow, type Follow, type Reminder } from "./reminders.ts";
import { summary } from "./feed.ts";
import { listingText } from "./telegram.ts";

export interface MailBook {
  /** Adress → bevakningskod. En adress har en bevakning, och en ny ersätter den gamla. */
  subscribers: Record<string, string>;
  /** Id på meddelanden som redan behandlats, med tidpunkt. */
  seen: Record<string, number>;
  /** Adress → det som ska påminnas om. */
  follow: Record<string, Follow>;
}
export const emptyBook = (): MailBook => ({ subscribers: {}, seen: {}, follow: {} });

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
  const book = JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8")) as MailBook;
  return { ...emptyBook(), ...book };
}

export interface Incoming {
  id: string;
  message: RelayMessage | null;
}

/** Adresser som ska få en bekräftelse. */
export interface Confirm {
  joined: string[];
  reminders: string[];
}

/** Det som ska skickas när boken är sparad. */
export interface MailOutbox extends Confirm {
  due: Reminder[];
}

const isFull = (book: MailBook, address: string) =>
  !(address in book.subscribers) && !(address in book.follow) && new Set([...Object.keys(book.subscribers), ...Object.keys(book.follow)]).size >= MAX_SUBSCRIBERS;

/** För in anmälningar, påminnelser och avanmälningar. */
export function applyMail(book: MailBook, incoming: Incoming[], password: string, now: number): Confirm {
  const joined = new Set<string>();
  const reminders = new Set<string>();
  for (const { id, message } of incoming) {
    if (book.seen[id]) continue;
    book.seen[id] = now;
    if (!message) continue;
    if (message.type === "leave") {
      const address = [...Object.keys(book.subscribers), ...Object.keys(book.follow)].find((a) => leaveTokenOf(password, a) === message.token);
      if (address) {
        delete book.subscribers[address];
        delete book.follow[address];
        joined.delete(address);
        reminders.delete(address);
      }
      continue;
    }
    const address = cleanAddress(message.address);
    if (!isAddress(address) || isFull(book, address)) continue;
    if (message.type === "remind") {
      const before = book.follow[address];
      // Den som har avslutat ska inte läggas till igen bara för att en gammal flik är öppen.
      if (!before && !message.start) continue;
      if (before && before.at > message.at) continue;
      if (message.stop) {
        delete book.follow[address];
        reminders.delete(address);
        continue;
      }
      book.follow[address] = cleanFollow(message, before);
      if (!before) reminders.add(address);
      continue;
    }
    if (!decode(message.code)) continue;
    if (book.subscribers[address] === message.code) continue;
    book.subscribers[address] = message.code;
    joined.add(address);
  }
  for (const [id, at] of Object.entries(book.seen)) if (now - at > REMEMBER) delete book.seen[id];
  return { joined: [...joined], reminders: [...reminders] };
}

const leaveUrl = (address: string, password: string, siteUrl: string) => `${siteUrl}#avsluta=${relaySecretOf(password)}.${leaveTokenOf(password, address)}`;
const footer = (address: string, code: string, password: string, siteUrl: string) =>
  `\n\nDu bevakar: ${describe(decode(code)!)}\nÄndra: ${siteUrl}#notiser\nAvsluta: ${leaveUrl(address, password, siteUrl)}\n`;

export function reminderStartMail(address: string, password: string, siteUrl: string): Mail {
  return {
    to: address,
    subject: "Påminnelser från Hyresradar Stockholm är på",
    text: `Du får ett mejl dagen innan sista anmälningsdag för lägenheter du sparat, och när det är dags att höra av dig till en värd på din kontaktlista.\n\nÄndra: ${siteUrl}#kontakter\n\nVar det inte du som slog på dem? Tryck på Avsluta.\nAvsluta alla mejl: ${leaveUrl(address, password, siteUrl)}\n`,
  };
}

export function reminderMail({ address, saved, contacts }: Reminder, password: string, siteUrl: string, listings: Listing[], today: string): Mail | null {
  const homes = saved.flatMap((id) => listings.find((l) => l.id === id) ?? []);
  if (homes.length === 0 && contacts.length === 0) return null;
  const first = homes[0];
  const day = (l: Listing) => (l.applyBy === today ? "i dag" : "i morgon");
  return {
    to: address,
    subject: first
      ? homes.length === 1 ? `Sista anmälningsdag ${day(first)}: ${first.title}, ${first.area}` : `${homes.length} sparade lägenheter stänger snart`
      : contacts.length === 1 ? `Dags att höra av dig till ${contacts[0]}` : `Dags att höra av dig till ${contacts.length} hyresvärdar`,
    text: [
      ...homes.map((l) => `Sista anmälningsdag är ${day(l)}.\n${listingText(l)}`),
      contacts.length > 0 && `Dags att höra av dig till:\n${contacts.map((name) => `- ${name}`).join("\n")}\n\nBrev och kontaktuppgifter: ${siteUrl}#kontakter\nMarkera dem som kontaktade där, så räknas nästa påminnelse om.`,
      `Avsluta alla mejl: ${leaveUrl(address, password, siteUrl)}\n`,
    ].filter(Boolean).join("\n\n"),
  };
}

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
