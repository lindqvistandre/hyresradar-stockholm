/** Kommuner i Stockholms län. */
export const MUNICIPALITIES = [
  "Botkyrka", "Danderyd", "Ekerö", "Haninge", "Huddinge", "Järfälla", "Lidingö", "Nacka", "Norrtälje",
  "Nykvarn", "Nynäshamn", "Salem", "Sigtuna", "Sollentuna", "Solna", "Stockholm", "Sundbyberg", "Södertälje",
  "Tyresö", "Täby", "Upplands-Bro", "Upplands Väsby", "Vallentuna", "Vaxholm", "Värmdö", "Österåker",
];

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

/** Stadsdelar i Stockholms stad. */
const STOCKHOLM = [
  "Farsta", "Farsta strand", "Hökarängen", "Gubbängen", "Tallkrogen", "Sköndal", "Bagarmossen", "Skarpnäck", "Kärrtorp", "Björkhagen",
  "Hammarbyhöjden", "Enskede", "Enskededalen", "Enskede gård", "Årsta", "Johanneshov", "Gullmarsplan", "Bandhagen", "Högdalen", "Rågsved",
  "Hagsätra", "Älvsjö", "Fruängen", "Hägersten", "Hägerstensåsen", "Midsommarkransen", "Telefonplan", "Västertorp", "Aspudden",
  "Gröndal", "Liljeholmen", "Skärholmen", "Bredäng", "Sätra", "Vårberg", "Södermalm", "Gamla stan", "Kungsholmen", "Norrmalm", "Vasastan",
  "Östermalm", "Gärdet", "Hjorthagen", "Norra Djurgårdsstaden", "Hammarby Sjöstad", "Bromma", "Abrahamsberg", "Alvik", "Traneberg",
  "Blackeberg", "Råcksta", "Vällingby", "Grimsta", "Hässelby", "Hässelby gård", "Hässelby strand", "Hässelby villastad", "Spånga",
  "Tensta", "Rinkeby", "Husby", "Akalla", "Kista", "Bromsten", "Solberga", "Svedmyra", "Stureby",
];

const key = (value: string) => value.toLowerCase().trim();
const districts = new Set(STOCKHOLM.map(key));
const byName = new Map(MUNICIPALITIES.map((name) => [key(name), name]));

/** Första träffen vinner, så skicka den mest precisa platsen först. */
export function municipalityOf(...places: (string | null | undefined)[]): string | null {
  for (const place of places) {
    if (!place) continue;
    const found = PLACES[key(place)] ?? (districts.has(key(place)) ? "Stockholm" : undefined) ?? byName.get(key(place));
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
  return { area, municipality: municipalityOf(area) ?? first };
}
