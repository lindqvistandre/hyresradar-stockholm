import type { Listing, ListingsFile } from "../shared/types.ts";
import { ALLOCATION_LABEL } from "../shared/criteria.ts";
import type { BotOutbox } from "./telegram.ts";
import { summary } from "./feed.ts";
import { type MailOutbox, mailsFor, openBook, reminderMail, reminderStartMail, sendMails, welcomeMail } from "./mail.ts";
import { stockholmTime } from "./reminders.ts";
import { DATA, readJson, readText, SITE_URL } from "./site.ts";
import { call, decrypt, notificationsFor, sendAll } from "./telegram.ts";

const fresh = (await readJson<Listing[]>(".tmp/new.json")) ?? [];

async function telegram(token: string) {
  const outbox = await readJson<BotOutbox>(".tmp/bot.json");
  if (!outbox) return;
  if (outbox.nextOffset !== null) await call(token, "getUpdates", { offset: outbox.nextOffset, limit: 1, timeout: 0 });
  const stored = await readText(`${DATA}/subscriptions.enc`);
  const messages = [...(stored ? notificationsFor(decrypt(stored, token), fresh, SITE_URL) : []), ...outbox.replies];
  const failed = await sendAll(token, messages);
  console.log(`Telegram: ${messages.length - failed} skickade, ${failed} misslyckades.`);
}

async function mail(user: string, password: string) {
  const outbox = await readJson<MailOutbox>(".tmp/mail.json");
  const stored = await readText(`${DATA}/mail.enc`);
  if (!outbox || !stored) return;
  const book = openBook(stored, password);
  const listings = (await readJson<ListingsFile>(`${DATA}/listings.json`))?.listings ?? [];
  const welcomes = outbox.joined.map((address) => welcomeMail(address, book.subscribers[address]!, password, SITE_URL, listings));
  const { today } = stockholmTime(new Date());
  const reminders = outbox.due.flatMap((reminder) => reminderMail(reminder, password, SITE_URL, listings, today) ?? []);
  const started = outbox.reminders.map((address) => reminderStartMail(address, password, SITE_URL));
  await sendMails(user, password, [...mailsFor(book, fresh, password, SITE_URL), ...reminders, ...welcomes, ...started]);
}

const COLORS = { "först-till-kvarn": 0xe5674a, lottning: 0x5b9bd5, "värdens-val": 0x8fb573, okänd: 0x8a9a94 } as const;

async function discord(webhook: string, listings: Listing[]) {
  // Discord tillåter tio kort per meddelande.
  for (let i = 0; i < listings.length; i += 10) {
    const batch = listings.slice(i, i + 10);
    const response = await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        content: i === 0 ? `**${listings.length} ${listings.length === 1 ? "ny lägenhet" : "nya lägenheter"} utan kötid**` : undefined,
        allowed_mentions: { parse: [] },
        embeds: batch.map((listing) => ({
          title: `${listing.title}, ${listing.area}`.slice(0, 250),
          url: listing.url,
          description: summary(listing),
          color: COLORS[listing.allocationType],
          fields: [
            { name: "Fördelning", value: ALLOCATION_LABEL[listing.allocationType], inline: true },
            { name: "Inflyttning", value: listing.availableFrom ?? "Se annonsen", inline: true },
            ...(listing.applyBy ? [{ name: "Anmäl senast", value: listing.applyBy, inline: true }] : []),
          ],
          footer: { text: listing.sourceName },
          timestamp: listing.firstSeenAt,
        })),
      }),
    });
    // Skriv aldrig ut adressen, den är hemlig.
    if (!response.ok) throw new Error(`Discord svarade ${response.status}`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  console.log(`Discord: ${listings.length} lägenheter skickade.`);
}

const { TELEGRAM_BOT_TOKEN, MAIL_USER, MAIL_APP_PASSWORD, DISCORD_WEBHOOK_URL } = process.env;
// En kanal som krånglar får inte stoppa de andra.
const jobs: [string, () => Promise<void>][] = [];
if (TELEGRAM_BOT_TOKEN) jobs.push(["Telegram", () => telegram(TELEGRAM_BOT_TOKEN)]);
if (MAIL_USER && MAIL_APP_PASSWORD) jobs.push(["Mejl", () => mail(MAIL_USER, MAIL_APP_PASSWORD)]);
if (DISCORD_WEBHOOK_URL) jobs.push(["Discord", () => discord(DISCORD_WEBHOOK_URL, fresh)]);
console.log(`${fresh.length} nya lägenheter. Kanaler: ${jobs.map(([name]) => name).join(", ") || "inga"}.`);
for (const [name, job] of jobs) {
  await job().catch((error: Error) => {
    console.log(`${name} misslyckades: ${error.message}`);
    process.exitCode = 1;
  });
}
