import { mkdir, writeFile } from "node:fs/promises";
import type { ListingsFile, Settings } from "../shared/types.ts";
import { DATA, readJson, readText, SITE_URL } from "./site.ts";
import { accessOf, applyUpdates, type BotOutbox, call, decrypt, encrypt, type Subscriptions, type Update } from "./telegram.ts";

const token = process.env.TELEGRAM_BOT_TOKEN;
const FILE = `${DATA}/subscriptions.enc`;
const file = await readJson<ListingsFile>(`${DATA}/listings.json`);

if (token && file) {
  const bot = await call<{ username: string }>(token, "getMe");
  const stored = await readText(FILE);
  let subs: Subscriptions = {};
  if (stored) {
    try {
      subs = decrypt(stored, token);
    } catch {
      console.log("Prenumerationerna är krypterade med en annan bot-nyckel. Börjar om från noll.");
    }
  }
  const access = (await readJson<Settings>("config/settings.json"))!.private ? accessOf(token) : null;
  const updates = await call<Update[]>(token, "getUpdates", { limit: 100, allowed_updates: ["message", "my_chat_member"] });
  const replies = applyUpdates(subs, updates, file.listings, SITE_URL, access);
  const last = updates.at(-1);
  await writeFile(FILE, encrypt(subs, token));
  await writeFile(`${DATA}/listings.json`, JSON.stringify({ ...file, telegramBot: bot.username, telegramAccess: access }, null, 1));
  await mkdir(".tmp", { recursive: true });
  await writeFile(".tmp/bot.json", JSON.stringify({ replies, nextOffset: last ? last.update_id + 1 : null } satisfies BotOutbox));
  console.log(`Telegram: ${updates.length} meddelanden lästa, ${Object.keys(subs).length} prenumeranter.`);
} else {
  console.log("TELEGRAM_BOT_TOKEN saknas, Telegram är avstängt.");
}
