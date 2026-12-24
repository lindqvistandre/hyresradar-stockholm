import type { AllocationType } from "../shared/types.ts";

export const ALLOCATION_LABEL: Record<AllocationType, string> = {
  "först-till-kvarn": "Först till kvarn",
  lottning: "Lottning",
  "värdens-val": "Värden väljer",
  okänd: "Okänd fördelning",
};

const TZ = "Europe/Stockholm";
const HOUR = 3_600_000;

export const number = (value: number) => value.toLocaleString("sv-SE");
export const rooms = (value: number) => `${number(value)} rum`;
export const dayMonth = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { day: "numeric", month: "long", timeZone: TZ });
export const time = (iso: string) => new Date(iso).toLocaleTimeString("sv-SE", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
export const dayTime = (iso: string) => `${dayMonth(iso)} kl. ${time(iso)}`;

export function ago(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 1) return "nyss";
  if (minutes < 60) return `för ${minutes} min sedan`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `för ${hours} tim sedan`;
  const days = Math.round(hours / 24);
  return days === 1 ? "för 1 dag sedan" : `för ${days} dagar sedan`;
}

export const hoursSince = (iso: string, now: number) => (now - Date.parse(iso)) / HOUR;

/** ISO-datum blir "1 februari", annan text visas som hyresvärden skrev den. */
export const moveIn = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? dayMonth(`${value}T12:00:00Z`) : value);
