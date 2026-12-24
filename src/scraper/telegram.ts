import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { ALLOCATION_LABEL, decode, describe, matches } from "../shared/criteria.ts";
import type { Listing } from "../shared/types.ts";
import { summary } from "./feed.ts";

/** Chatt-id och bevakningskoder. Inget namn, nummer eller annat sparas. */
export type Subscriptions = Record<string, string[]>;
export interface Outgoing {
  chat: string;
  text: string;
}
export interface BotOutbox {
  replies: Outgoing[];
  /** Kvitteras först när prenumerationerna är sparade, så att inget går förlorat. */
  nextOffset: number | null;
}

export interface Update {
  update_id: number;
  message?: { chat: { id: number; type: string }; text?: string };
  my_chat_member?: { chat: { id: number }; new_chat_member: { status: string } };
}

const MAX_PER_CHAT = 5;
const API = process.env.TELEGRAM_API ?? "https://api.telegram.org";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function call<T>(token: string, method: string, body: object = {}): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(`${API}/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    const answer = (await response.json()) as { ok: boolean; result: T; description?: string; parameters?: { retry_after?: number } };
    if (answer.ok) return answer.result;
    if (attempt < 4 && (response.status === 429 || response.status >= 500)) {
      await sleep(((answer.parameters?.retry_after ?? attempt) + 0.5) * 1000);
      continue;
    }
    // Skriv aldrig ut adressen, den innehåller botens nyckel.
    throw new Error(`Telegram ${method}: ${response.status} ${answer.description ?? ""}`);
  }
}

/** Åtta tecken som bara den som låst upp sidan får se. */
export const accessOf = (token: string) => createHmac("sha256", token).update("telegram-access").digest("base64url").replace(/[-_]/g, "x").slice(0, 8);

// Grenen data kan läsas av alla, så prenumerationerna krypteras med en nyckel som härleds ur botens hemliga token.
const keyOf = (token: string) => Buffer.from(hkdfSync("sha256", token, "hyresradar", "prenumerationer", 32));

export function encrypt(subs: Subscriptions, token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyOf(token), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(subs), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function decrypt(data: string, token: string): Subscriptions {
  const raw = Buffer.from(data, "base64");
  const decipher = createDecipheriv("aes-256-gcm", keyOf(token), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8")) as Subscriptions;
}

/** Tolkar meddelanden till boten, ändrar prenumerationerna och returnerar svaren. */
export function applyUpdates(subs: Subscriptions, updates: Update[], listings: Listing[], siteUrl: string, access: string | null = null): Outgoing[] {
  const replies: Outgoing[] = [];
  for (const update of updates) {
    if (update.my_chat_member && ["kicked", "left"].includes(update.my_chat_member.new_chat_member.status)) {
      delete subs[String(update.my_chat_member.chat.id)];
      continue;
    }
    const message = update.message;
    if (!message?.text || message.chat.type !== "private") continue;
    const chat = String(message.chat.id);
    const reply = (text: string) => replies.push({ chat, text });
    const own = subs[chat] ?? [];
    const list = () => own.map((code, i) => {
      const criteria = decode(code);
      return `${i + 1}. ${criteria ? describe(criteria) : "Fungerar inte längre, ta bort den och skapa en ny"}`;
    }).join("\n");
    const [command, sent = ""] = message.text.trim().split(/\s+/, 2);
    let argument = sent;
    if (access && own.length === 0 && !(command === "/start" && sent.startsWith(access))) {
      reply("Den här boten är privat. Be den som driver sidan om en länk.");
      continue;
    }
    if (access && command === "/start") argument = sent.startsWith(access) ? sent.slice(access.length) : "";

    if (command === "/start" && argument) {
      const criteria = decode(argument);
      if (!criteria) reply(`Länken gick inte att läsa. Skapa en ny på ${siteUrl}#notiser`);
      else if (own.includes(argument)) reply("Den bevakningen har du redan.");
      else if (own.length >= MAX_PER_CHAT) reply(`Du kan ha högst ${MAX_PER_CHAT} bevakningar. Ta bort en med till exempel /bort 1\n\n${list()}`);
      else {
        subs[chat] = [...own, argument];
        const count = listings.filter((l) => matches(l, criteria)).length;
        reply(`Klart. Du får ett meddelande när något nytt dyker upp.\n\nBevakar: ${describe(criteria)}\nJust nu finns ${count} som matchar: ${siteUrl}\n\n/lista visar dina bevakningar\n/stopp tar bort alla`);
      }
    } else if (command === "/stopp" || command === "/stop") {
      delete subs[chat];
      reply("Alla dina bevakningar är borttagna och inget om dig sparas längre.");
    } else if (command === "/bort") {
      const index = Number(argument) - 1;
      if (own[index] === undefined) reply(own.length > 0 ? `Skriv /bort följt av numret.\n\n${list()}` : "Du har inga bevakningar.");
      else {
        const rest = own.filter((_, i) => i !== index);
        if (rest.length > 0) subs[chat] = rest;
        else delete subs[chat];
        reply("Bevakningen är borttagen.");
      }
    } else if (command === "/lista") {
      reply(own.length > 0 ? `${list()}\n\nTa bort en med /bort och numret, eller alla med /stopp.` : `Du har inga bevakningar. Skapa en på ${siteUrl}#notiser`);
    } else {
      reply(`Hej! Välj vad du vill bevaka på ${siteUrl}#notiser och tryck på Telegram-knappen där.\n\n/lista visar dina bevakningar\n/stopp tar bort alla`);
    }
  }
  return replies;
}

export function listingText(l: Listing): string {
  return [
    `${l.title}, ${l.area}`,
    summary(l),
    `${l.sourceName}. ${ALLOCATION_LABEL[l.allocationType]}.`,
    l.availableFrom && `Inflyttning: ${l.availableFrom}`,
    l.applyBy && `Anmäl senast: ${l.applyBy}`,
    l.note,
    l.url,
  ].filter(Boolean).join("\n");
}

/** En notis per lägenhet och chatt, även om flera bevakningar träffar. Många på en gång slås ihop. */
export function notificationsFor(subs: Subscriptions, fresh: Listing[], siteUrl: string): Outgoing[] {
  // Först till kvarn är mest bråttom.
  const ordered = [...fresh].sort((a, b) => Number(b.allocationType === "först-till-kvarn") - Number(a.allocationType === "först-till-kvarn"));
  return Object.entries(subs).flatMap(([chat, codes]) => {
    const criteria = codes.flatMap((code) => decode(code) ?? []);
    const hits = ordered.filter((l) => criteria.some((c) => matches(l, c)));
    const messages = hits.slice(0, 8).map((l) => ({ chat, text: `Ny lägenhet\n${listingText(l)}` }));
    if (hits.length > 8) messages.push({ chat, text: `Och ${hits.length - 8} till: ${siteUrl}` });
    return messages;
  });
}

export async function sendAll(token: string, messages: Outgoing[]): Promise<number> {
  let failed = 0;
  for (const { chat, text } of messages) {
    await call(token, "sendMessage", { chat_id: chat, text, link_preview_options: { is_disabled: true } }).catch(() => failed++);
    // Telegram tillåter omkring 30 meddelanden i sekunden.
    await sleep(50);
  }
  return failed;
}
