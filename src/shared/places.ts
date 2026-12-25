import type { Listing } from "./types.ts";
import { MUNICIPALITIES } from "./municipalities.ts";

/** Val för hela innerstaden. */
export const INNER_CITY = "Innerstan";

/** Innerstadens delar, med de namn hyresvärdar och tunnelbanan använder. Lägg till fler vid behov. */
const PARTS = {
  Södermalm: [
    "Hornstull", "Zinkensdamm", "Mariatorget", "Maria", "Maria Magdalena", "Högalid", "Slussen", "Medborgarplatsen", "Skanstull", "Katarina", "Sofia",
    "Sofo", "Nytorget", "Vitabergsparken", "Norra Hammarbyhamnen", "Danvikstull", "Rosenlund", "Tanto", "Tantolunden", "Södra station",
    "Reimersholme", "Långholmen",
  ],
  "Gamla stan": ["Riddarholmen", "Staden mellan broarna"],
  Norrmalm: ["City", "T-centralen", "Centralen", "Hötorget", "Klara", "Hagastaden", "Rådmansgatan", "Skeppsholmen", "Blasieholmen", "Kungsträdgården"],
  Vasastan: ["Vasastaden", "Odenplan", "Sankt Eriksplan", "Sibirien", "Birkastan", "Rörstrand", "Karlberg", "Norrtull", "Röda bergen"],
  Östermalm: [
    "Östermalmstorg", "Stureplan", "Karlaplan", "Gärdet", "Ladugårdsgärdet", "Hjorthagen", "Ropsten", "Norra Djurgårdsstaden", "Norra Djurgården",
    "Djurgården", "Stadion", "Lärkstaden", "Tekniska högskolan", "Engelbrekt", "Värtahamnen", "Diplomatstaden",
  ],
  Kungsholmen: [
    "Fridhemsplan", "Rådhuset", "Stadshagen", "Kristineberg", "Hornsberg", "Thorildsplan", "Fredhäll", "Marieberg", "Lindhagen", "Västermalm",
    "Stora Essingen", "Lilla Essingen", "Essingeöarna", "Essingen",
  ],
} as const satisfies Record<string, readonly string[]>;

export const INNER_PARTS = Object.keys(PARTS);

/** Allt som går att välja som plats. Ordningen ingår i sparade bevakningar, så lägg bara till sist. */
export const PLACE_CHOICES: string[] = [...MUNICIPALITIES, INNER_CITY, ...INNER_PARTS];

/** Stadsdelar i Stockholms stad utanför innerstaden. */
export const OUTER_DISTRICTS = [
  "Farsta", "Farsta strand", "Larsboda", "Fagersjö", "Hökarängen", "Gubbängen", "Tallkrogen", "Svedmyra", "Sköndal", "Bagarmossen", "Skarpnäck",
  "Skarpnäcks gård", "Kärrtorp", "Björkhagen", "Enskede", "Enskededalen", "Enskede gård", "Gamla Enskede", "Årsta", "Årstaberg", "Årstadal", "Johanneshov",
  "Gullmarsplan", "Slakthusområdet", "Söderstaden", "Globen", "Hammarbyhöjden", "Hammarby Sjöstad", "Södra Hammarbyhamnen", "Bandhagen", "Högdalen",
  "Örby", "Rågsved", "Hagsätra", "Älvsjö", "Solberga", "Stureby", "Liseberg", "Långbro", "Långsjö", "Herrängen", "Fruängen", "Hägersten",
  "Hägerstensåsen", "Midsommarkransen", "Telefonplan", "Västberga", "Västertorp", "Mälarhöjden", "Axelsberg", "Örnsberg", "Aspudden", "Gröndal",
  "Liljeholmen", "Liljeholmskajen", "Skärholmen", "Bredäng", "Sätra", "Vårberg", "Bromma", "Abrahamsberg", "Alvik", "Traneberg", "Minneberg", "Ulvsunda",
  "Brommaplan", "Åkeslund", "Åkeshov", "Ängby", "Södra Ängby", "Norra Ängby", "Blackeberg", "Råcksta", "Vinsta", "Vällingby", "Grimsta", "Beckomberga",
  "Hässelby", "Hässelby gård", "Hässelby strand", "Hässelby villastad", "Villastaden", "Spånga", "Tensta", "Hjulsta", "Rinkeby", "Bromstensstaden",
  "Husby", "Akalla", "Kista", "Bromsten", "Solhem", "Flysta", "Sundby",
];

export const placeKey = (value: string) => value.toLowerCase().trim().replace(/^(s:t|s:ta|st|s\.t)\.?\s+/, "sankt ").replace(/\s+/g, " ");

const partByName = new Map<string, string>(
  Object.entries(PARTS).flatMap(([part, names]) => [part, ...names].map((name) => [placeKey(name), part] as const)),
);
const outer = new Set(OUTER_DISTRICTS.map(placeKey));
const WHOLE_INNER = new Set(["innerstan", "innerstaden", "stockholms innerstad", "stockholm innerstad", "centrala stockholm", "stockholm city"].map(placeKey));

/** Namn som räcker för att veta att platsen ligger i Stockholms stad. "City" och "Centrum" finns i fler kommuner. */
const AMBIGUOUS = new Set(["city", "centralen", "stadion", "maria", "sofia", "katarina", "klara", "tanto", "karlberg", "sundby", "villastaden", "rådhuset"]);
export const isStockholmDistrict = (name: string) => {
  const key = placeKey(name);
  return !AMBIGUOUS.has(key) && (partByName.has(key) || outer.has(key) || WHOLE_INNER.has(key));
};

/** Delen av innerstaden för ett platsnamn, till exempel Hornstull → Södermalm. */
export const partOf = (name: string): string | null => partByName.get(placeKey(name)) ?? null;

/**
 * Var i staden lägenheten ligger: en del av innerstaden, INNER_CITY när delen är okänd,
 * "utanför", eller null när annonsen inte säger tillräckligt.
 */
export function zoneOf(l: Pick<Listing, "area" | "municipality">): string | null {
  if (l.municipality === null) return null;
  if (l.municipality !== "Stockholm") return "utanför";
  const names = [l.area, ...l.area.split(/\s+-\s+|[,/]/)];
  for (const name of names) {
    const part = partOf(name);
    if (part) return part;
    if (outer.has(placeKey(name))) return "utanför";
    if (WHOLE_INNER.has(placeKey(name))) return INNER_CITY;
  }
  return null;
}

/** Sant om lägenheten ligger på någon av platserna. Okänt läge räknas som en träff, så att inget missas. */
export function inPlaces(l: Pick<Listing, "area" | "municipality">, places: string[]): boolean {
  if (places.length === 0 || l.municipality === null || places.includes(l.municipality)) return true;
  const inner = places.filter((place) => place === INNER_CITY || INNER_PARTS.includes(place));
  if (inner.length === 0) return false;
  const zone = zoneOf(l);
  if (zone === "utanför") return false;
  return zone === null || zone === INNER_CITY || inner.includes(INNER_CITY) || inner.includes(zone);
}
