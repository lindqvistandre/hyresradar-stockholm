import nodemailer from "nodemailer";
import { type Criteria, decode, describe, matches, NO_CRITERIA } from "../shared/criteria.ts";
import type { Listing } from "../shared/types.ts";
import { summary } from "./feed.ts";
import { listingText } from "./telegram.ts";

export interface MailSubscriber {
  address: string;
  criteria: Criteria;
}

/** En mottagare per rad: adress, och om man vill en bevakningskod från sidan. */
export function parseSubscribers(text: string): { subscribers: MailSubscriber[]; invalidRows: number[] } {
  const subscribers: MailSubscriber[] = [];
  const invalidRows: number[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const [address, code] = line.trim().split(/\s+/);
    if (!address) return;
    const criteria = code ? decode(code) : NO_CRITERIA;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address) || !criteria) invalidRows.push(i + 1);
    else subscribers.push({ address, criteria });
  });
  return { subscribers, invalidRows };
}

export function mailFor(subscriber: MailSubscriber, fresh: Listing[], siteUrl: string) {
  const hits = fresh.filter((l) => matches(l, subscriber.criteria));
  if (hits.length === 0) return null;
  const first = hits[0]!;
  return {
    to: subscriber.address,
    subject: hits.length === 1 ? `Ny lägenhet: ${first.title}, ${first.area} (${summary(first)})` : `${hits.length} nya lägenheter utan kötid`,
    text: `${hits.map(listingText).join("\n\n")}\n\nBevakar: ${describe(subscriber.criteria)}\nAlla lägenheter: ${siteUrl}\n`,
  };
}

export async function sendMails(user: string, password: string, list: string, fresh: Listing[], siteUrl: string): Promise<void> {
  const { subscribers, invalidRows } = parseSubscribers(list);
  if (invalidRows.length > 0) console.log(`MAIL_SUBSCRIBERS: rad ${invalidRows.join(", ")} kunde inte läsas.`);
  const mails = subscribers.flatMap((s) => mailFor(s, fresh, siteUrl) ?? []);
  if (mails.length === 0) return console.log("Inga mejl att skicka.");
  const transport = nodemailer.createTransport({
    host: process.env.MAIL_HOST || "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass: password.replace(/\s/g, "") },
  });
  let failed = 0;
  // Loggen är öppen för alla, så skriv aldrig ut adresser.
  for (const mail of mails) await transport.sendMail({ from: `Hyresradar Stockholm <${user}>`, ...mail }).catch(() => failed++);
  transport.close();
  console.log(`Skickade ${mails.length - failed} mejl${failed ? `, ${failed} misslyckades` : ""}.`);
  if (failed) process.exitCode = 1;
}
