import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium, type Browser } from "playwright";
import { ADAPTERS } from "../adapters/index.ts";
import type { AdapterContext, LandlordAdapter } from "../adapters/types.ts";
import { LANDLORDS, type LandlordId } from "../shared/landlords.ts";
import type { Settings } from "../shared/types.ts";
import { buildFeed } from "./feed.ts";
import { applyResult, emptyHistory, type History, HISTORY_VERSION, prune, type ScrapeResult, toPublicFile } from "./history.ts";

const DATA = "public/data";
const ATTEMPTS = 2;
/** Victoriahems första körning läser många detaljsidor. Senare körningar läser bara de nya. */
const TIME_LIMIT = 480_000;
const REPO = process.env.GITHUB_REPOSITORY ?? "lindqvistandre/hyresradar-stockholm";
const [owner, repoName] = REPO.split("/");
const SITE_URL = process.env.SITE_URL || `https://${owner}.github.io/${repoName}/`;

/** Hjälp vid felsökning: vad varje adapter såg, och sidans text när något gick fel. */
interface Diagnostics {
  log: string[];
  url?: string;
  title?: string;
  text?: string;
}
const diagnostics: Record<string, Diagnostics> = {};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function readJson<T>(path: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function attempt(browser: Browser, userAgent: string, adapter: LandlordAdapter, history: History): Promise<ScrapeResult> {
  const context = await browser.newContext({ locale: "sv-SE", timezoneId: "Europe/Stockholm", userAgent, viewport: { width: 1280, height: 1600 } });
  context.setDefaultTimeout(20_000);
  context.setDefaultNavigationTimeout(40_000);
  await context.route("**/*", (route) =>
    ["image", "media", "font"].includes(route.request().resourceType()) ? route.abort() : route.continue(),
  );
  // tsx lägger in anrop till __name i funktioner som skickas till webbläsaren.
  await context.addInitScript("globalThis.__name = (fn) => fn;");
  const page = await context.newPage();
  let timer: NodeJS.Timeout | undefined;
  try {
    const ctx: AdapterContext = {
      page,
      log: (message) => {
        console.log(`  ${message}`);
        diagnostics[adapter.id]!.log.push(message);
      },
      detail: async (externalId, load) => {
        const key = `${adapter.id}:${externalId}`;
        const known = history.details[key];
        const now = new Date().toISOString();
        if (known) return (history.details[key] = { ...known, checkedAt: now });
        await sleep(400);
        return (history.details[key] = { ...(await load()), checkedAt: now });
      },
    };
    const limit = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Tidsgränsen för hyresvärden nåddes")), TIME_LIMIT);
    });
    return { ok: true, listings: await Promise.race([adapter.scrape(ctx), limit]) };
  } catch (error) {
    const message = (error as Error).message.split("\n")[0]!.slice(0, 200);
    const title = await page.title().catch(() => "");
    const text = await page.locator("body").innerText({ timeout: 3000 }).catch(() => "");
    Object.assign(diagnostics[adapter.id]!, { url: page.url(), title, text: text.slice(0, 3000) });
    diagnostics[adapter.id]!.log.push(`FEL: ${message}`);
    console.log(`  FEL: ${message} (sida: ${page.url()}, titel: ${title})`);
    return { ok: false, error: message };
  } finally {
    clearTimeout(timer);
    await context.close().catch(() => undefined);
  }
}

const settings = (await readJson<Settings>("config/settings.json"))!;
const now = new Date();
const stored = await readJson<History>(`${DATA}/history.json`);
const history = stored?.version === HISTORY_VERSION ? stored : emptyHistory(now);
const only = process.argv.slice(2);
const ids = (Object.keys(LANDLORDS) as LandlordId[]).filter(
  (id) => !settings.disabledSources.includes(id) && (only.length === 0 || only.includes(id)),
);

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
// Berätta vilka vi är, så att en hyresvärd som har synpunkter kan höra av sig.
const userAgent = `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${browser.version()} Safari/537.36 HyresradarStockholm/1.0 (+https://github.com/${REPO})`;

const fresh: string[] = [];
let failures = 0;
try {
  for (const id of ids) {
    console.log(LANDLORDS[id].name);
    diagnostics[id] = { log: [] };
    let result: ScrapeResult = { ok: false, error: "Inte körd" };
    for (let n = 1; n <= ATTEMPTS && !result.ok; n++) {
      if (n > 1) await sleep(5000);
      result = await attempt(browser, userAgent, ADAPTERS[id], history);
    }
    if (result.ok) console.log(`  OK: ${result.listings.length} lägenheter`);
    else failures++;
    fresh.push(...applyResult(history, LANDLORDS[id], result, now));
    await sleep(1500 + Math.random() * 1500);
  }
} finally {
  await browser.close();
}

prune(history, now);
const file = toPublicFile(history, Object.values(LANDLORDS), settings, now);
await mkdir(DATA, { recursive: true });
await mkdir(".tmp", { recursive: true });
await writeFile(`${DATA}/history.json`, JSON.stringify(history));
await writeFile(`${DATA}/listings.json`, JSON.stringify(file, null, 1));
await writeFile(`${DATA}/feed.xml`, buildFeed(file, SITE_URL));
await writeFile(`${DATA}/diagnostics.json`, JSON.stringify(diagnostics, null, 1));
await writeFile(".tmp/new.json", JSON.stringify(file.listings.filter((listing) => fresh.includes(listing.id))));

console.log(`\nKlart: ${file.listings.length} lägenheter, ${fresh.length} nya, ${failures} av ${ids.length} värdar med fel.`);
