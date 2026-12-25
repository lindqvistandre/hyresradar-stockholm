import { MUNICIPALITIES } from "../shared/municipalities.ts";
import { isStockholmDistrict } from "../shared/places.ts";

/** Orter som hyresvärdar skriver i stället för kommunen. Lägg till fler vid behov. */
const PLACES: Record<string, string> = {
  åkersberga: "Österåker", bro: "Upplands-Bro", "bro mälarstad": "Upplands-Bro", kungsängen: "Upplands-Bro",
  märsta: "Sigtuna", valsta: "Sigtuna", saltsjöbaden: "Nacka", fisksätra: "Nacka", orminge: "Nacka", älta: "Nacka",
  alby: "Botkyrka", fittja: "Botkyrka", hallunda: "Botkyrka", norsborg: "Botkyrka", tumba: "Botkyrka", tullinge: "Botkyrka",
  brandbergen: "Haninge", jordbro: "Haninge", handen: "Haninge", västerhaninge: "Haninge", vega: "Haninge",
  visättra: "Huddinge", vårby: "Huddinge", flemingsberg: "Huddinge", skogås: "Huddinge", trångsund: "Huddinge", segeltorp: "Huddinge",
  järna: "Södertälje", ronna: "Södertälje", hovsjö: "Södertälje", geneta: "Södertälje", bollmora: "Tyresö",
  näsbypark: "Täby", "näsby park": "Täby", jakobsberg: "Järfälla", barkarby: "Järfälla", kallhäll: "Järfälla", viksjö: "Järfälla",
  gustavsberg: "Värmdö", rimbo: "Norrtälje", hallstavik: "Norrtälje", ösmo: "Nynäshamn", råsunda: "Solna", hallonbergen: "Sundbyberg",
  rissne: "Sundbyberg", "väsby": "Upplands Väsby",
};

const key = (value: string) => value.toLowerCase().trim();
const byName = new Map(MUNICIPALITIES.map((name) => [key(name), name]));

/** Första träffen vinner, så skicka den mest precisa platsen först. */
export function municipalityOf(...places: (string | null | undefined)[]): string | null {
  for (const place of places) {
    if (!place) continue;
    const found = PLACES[key(place)] ?? (isStockholmDistrict(place) ? "Stockholm" : undefined) ?? byName.get(key(place));
    if (found) return found;
  }
  return null;
}

/** "Haninge - Brandbergen" → kommun Haninge, område Brandbergen. */
export function splitPlace(text: string): { area: string; municipality: string | null } {
  const parts = text.split(/\s+-\s+/).map((part) => part.trim()).filter(Boolean);
  const area = parts.at(-1) ?? text.trim();
  const first = municipalityOf(parts[0]);
  // "Gävle - Sätra" ligger inte i länet, även om Sätra också finns i Stockholm.
  if (!first) return { area, municipality: null };
  // "Södertälje - Östermalm" ligger i Södertälje. Stockholm används däremot ibland om hela länet.
  if (first !== "Stockholm" && isStockholmDistrict(area)) return { area, municipality: first };
  return { area, municipality: municipalityOf(area) ?? first };
}
