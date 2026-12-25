import type { Remind } from "../shared/relay.ts";
import type { Listing } from "../shared/types.ts";
import type { MailBook } from "./mail.ts";

export interface Follow {
  saved: string[];
  contacts: [name: string, due: string][];
  /** När webbläsaren skickade uppgifterna. */
  at: number;
  /** Redan påmint om. */
  done: string[];
}

export interface Reminder {
  address: string;
  saved: string[];
  contacts: string[];
}

const contactKey = ([name, due]: [string, string]) => `${name}|${due}`;
/** Den som inte hör av sig påminns igen var trettionde dag. */
const round = (due: string, today: string) => Math.floor((Date.parse(today) - Date.parse(due)) / (30 * 86_400_000));

/** Uppgifterna kommer utifrån. Punkt och snedstreck tas bort så att ett namn aldrig blir en länk i mejlet. */
export function cleanFollow(message: Remind, before: Follow | undefined): Follow {
  const saved = message.saved.filter((id) => /^[\w-]{1,40}$/.test(id)).slice(0, 40);
  const contacts = message.contacts
    .filter(([, due]) => /^\d{4}-\d{2}-\d{2}$/.test(due))
    .map(([name, due]): [string, string] => [name.replace(/[^\p{L}\p{N} &-]/gu, "").trim().slice(0, 40), due])
    .filter(([name]) => name)
    .slice(0, 25);
  const current = new Set([...saved, ...contacts.map(contactKey)]);
  return { saved, contacts, at: message.at, done: (before?.done ?? []).filter((key) => current.has(key.replace(/#\d+$/, ""))) };
}

export function stockholmTime(now: Date): { today: string; tomorrow: string; hour: number } {
  const day = (date: Date) => date.toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });
  const today = day(now);
  const next = new Date(`${today}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return { today, tomorrow: next.toISOString().slice(0, 10), hour: Number(now.toLocaleTimeString("sv-SE", { timeZone: "Europe/Stockholm", hour: "2-digit" }).slice(0, 2)) };
}

/** Påminnelser att skicka nu. Markerar dem som skickade i boken. */
export function remindersDue(book: MailBook, listings: Listing[], { today, tomorrow, hour }: ReturnType<typeof stockholmTime>): Reminder[] {
  // Ingen vill ha dem mitt i natten.
  if (hour < 8 || hour >= 22) return [];
  const closing = new Set(listings.filter((l) => l.applyBy === today || l.applyBy === tomorrow).map((l) => l.id));
  return Object.entries(book.follow).flatMap(([address, follow]) => {
    const saved = follow.saved.filter((id) => closing.has(id) && !follow.done.includes(id));
    const keyOf = (c: [string, string]) => `${contactKey(c)}#${round(c[1], today)}`;
    const contacts = follow.contacts.filter((c) => c[1] <= today && !follow.done.includes(keyOf(c)));
    if (saved.length === 0 && contacts.length === 0) return [];
    follow.done.push(...saved, ...contacts.map(keyOf));
    return { address, saved, contacts: contacts.map(([name]) => name) };
  });
}
