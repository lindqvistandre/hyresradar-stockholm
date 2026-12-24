// Avgör om det är dags att kontrollera hyresvärdarna. Timern väcker workflowet var 15:e minut,
// och config/settings.json bestämmer hur ofta det faktiskt görs något.
import { appendFileSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** GitHub startar ofta schemalagda körningar för sent, så ge några minuters marginal. */
const SLACK_MINUTES = 7;

export function isDue(settings, lastRun, now) {
  if (!lastRun) return { due: true, reason: "ingen tidigare körning" };
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "Europe/Stockholm" }).format(now));
  const isDay = hour >= settings.dayStartsAtHour && hour < settings.dayEndsAtHour;
  const interval = isDay ? settings.dayIntervalMinutes : settings.nightIntervalMinutes;
  const elapsed = (now.getTime() - Date.parse(lastRun)) / 60_000;
  return { due: elapsed >= interval - SLACK_MINUTES, reason: `${Math.round(elapsed)} min sedan förra, intervall ${interval} min` };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const settings = JSON.parse(readFileSync("config/settings.json", "utf8"));
  let lastRun = null;
  try {
    lastRun = JSON.parse(readFileSync("public/data/meta.json", "utf8")).updatedAt;
  } catch {
    // Första körningen har ingen data.
  }
  const forced = process.env.GITHUB_EVENT_NAME !== "schedule" && process.env.AUTO !== "true";
  // En låst sida utan nycklar får aldrig sparas eller publiceras. Provkör i så fall bara.
  const ready = !settings.private || Boolean(process.env.SITE_KEYS?.trim());
  if (!ready) console.log("::warning::SITE_KEYS saknas, så inget sparas eller publiceras. Se README, Låst sida.");
  let { due, reason } = isDue(settings, lastRun, new Date());
  if (!ready && !forced) [due, reason] = [false, "SITE_KEYS saknas"];
  console.log(`${forced ? "Startad manuellt eller av en ändring" : reason}. ${forced || due ? "Kör." : "Hoppar över."}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `due=${forced || due}\nready=${ready}\n`);
}
