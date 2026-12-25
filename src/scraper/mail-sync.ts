import { mkdir, writeFile } from "node:fs/promises";
import { RELAY_HOST, topicOf, unpack } from "../shared/relay.ts";
import type { ListingsFile, Settings } from "../shared/types.ts";
import { applyMail, emptyBook, type Incoming, type MailOutbox, lockBook, openBook, relaySecretOf, reportMailError, transportFor } from "./mail.ts";
import { remindersDue, stockholmTime } from "./reminders.ts";
import { DATA, readJson, readText } from "./site.ts";

const { MAIL_USER: user, MAIL_APP_PASSWORD: password } = process.env;
const FILE = `${DATA}/mail.enc`;
const LISTINGS = `${DATA}/listings.json`;

async function poll(secret: string): Promise<Incoming[]> {
  const url = `${process.env.RELAY_HOST ?? RELAY_HOST}/${await topicOf(secret)}/json?poll=1&since=all`;
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
    if (response?.ok) {
      const rows = (await response.text()).split("\n").filter(Boolean).map((line) => JSON.parse(line) as { id: string; event: string; message?: string });
      const messages = rows.filter((row) => row.event === "message" && row.message);
      return Promise.all(messages.map(async (row) => ({ id: row.id, message: await unpack(row.message!, secret) })));
    }
    if (attempt === 4) throw new Error(`Brevlådan svarade inte (${response?.status ?? "nätverksfel"}). Anmälningar ligger kvar i 12 timmar och hämtas nästa gång.`);
    await new Promise((resolve) => setTimeout(resolve, attempt * 5000));
  }
}

const file = await readJson<ListingsFile>(LISTINGS);
const isPrivate = (await readJson<Settings>("config/settings.json"))!.private;

if (!user || !password || !file) {
  console.log("Mejl är avstängt: MAIL_USER eller MAIL_APP_PASSWORD saknas.");
} else if (!isPrivate) {
  console.log("Mejl är avstängt: på en öppen sida skulle vem som helst kunna anmäla andras adresser.");
} else {
  const transport = transportFor(user, password);
  const works = await transport.verify().then(() => true, (error) => (reportMailError(error), false));
  transport.close();
  if (works) {
    const secret = relaySecretOf(password);
    await writeFile(LISTINGS, JSON.stringify({ ...file, mailRelay: secret }, null, 1));
    const stored = await readText(FILE);
    let book = emptyBook();
    if (stored) {
      try {
        book = openBook(stored, password);
      } catch {
        console.log("::warning title=Mejl::Applösenordet har bytts, så mejllistan börjar om. Alla behöver anmäla sig igen.");
      }
    }
    const incoming = await poll(secret).catch((error: Error) => (console.log(`::warning title=Mejl::${error.message}`), []));
    const confirm = applyMail(book, incoming, password, Date.now());
    // Markeras innan de skickas, så att ingen får samma påminnelse två gånger.
    const due = remindersDue(book, file.listings, stockholmTime(new Date()));
    await writeFile(FILE, lockBook(book, password));
    await mkdir(".tmp", { recursive: true });
    await writeFile(".tmp/mail.json", JSON.stringify({ ...confirm, due } satisfies MailOutbox));
    console.log("Mejl: inloggningen fungerar och anmälningarna är hämtade.");
  } else process.exitCode = 1;
}
