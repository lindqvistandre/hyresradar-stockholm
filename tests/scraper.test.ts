import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error Skriptet är ren JavaScript, eftersom det körs före installationen.
import { isDue } from "../scripts/should-run.mjs";
import { parseHeimstadenCard } from "../src/adapters/heimstaden.ts";
import { parseLundbergsCard } from "../src/adapters/lundbergs.ts";
import { parseMomentumCard, parseTableRow, statedCount } from "../src/adapters/momentum.ts";
import { isFirstCome, parseStenaCard } from "../src/adapters/stena.ts";
import type { RawListing } from "../src/adapters/types.ts";
import { applyResult, emptyHistory, toPublicFile } from "../src/scraper/history.ts";
import { parseDate, parseRent, parseRooms, parseSqm } from "../src/scraper/parse.ts";
import { splitPlace } from "../src/scraper/region.ts";
import { parsePosts } from "../src/adapters/edslov.ts";
import { parseFahlin } from "../src/adapters/fahlin.ts";
import { LANDLORDS } from "../src/shared/landlords.ts";
import type { Settings } from "../src/shared/types.ts";

const card = (href: string, heading: string | null, lines: string[]) => ({ href, heading, label: null, lines, html: "" });

test("tolkar svenska tal och datum", () => {
  assert.equal(parseRent("8\u00a0765 kr"), 8765);
  assert.equal(parseRent("8496 kr/mån"), 8496);
  assert.equal(parseRent("Funäsgatan 36\n16 112 kr/månad"), 16112);
  assert.equal(parseSqm("77.4 m²"), 77.4);
  assert.equal(parseSqm("72 m\n2"), 72);
  assert.equal(parseRooms("3,5 rum och kök"), 3.5);
  assert.equal(parseRooms("4 RoK"), 4);
  assert.equal(parseDate("1 februari, 2027"), "2027-02-01");
  assert.equal(parseDate("Nu / enligt överenskommelse"), "Nu / enligt överenskommelse");
});

test("hittar kommunen", () => {
  assert.deepEqual(splitPlace("Haninge - Brandbergen"), { area: "Brandbergen", municipality: "Haninge" });
  assert.deepEqual(splitPlace("Stockholm - Bro Mälarstad"), { area: "Bro Mälarstad", municipality: "Upplands-Bro" });
  assert.deepEqual(splitPlace("Stockholm - Vällingby"), { area: "Vällingby", municipality: "Stockholm" });
  assert.equal(splitPlace("Gävle - Sätra").municipality, null);
  assert.deepEqual(splitPlace("Spånga - Rinkeby"), { area: "Rinkeby", municipality: "Stockholm" });
  assert.equal(splitPlace("Norrköping - Hageby").municipality, null);
});

test("läser kort från Wåhlin och Victoriahem", () => {
  const listing = parseMomentumCard(
    card("https://x.se/ledigt/detalj/id/180-4-1201", "Lysviksgatan 89", [
      "Lysviksgatan 89", "8 765 kr", "•", "72 m", "2", "3 Rum och kök", "Farsta", "Tillgänglig fr.o.m 2027-02-01", "Bolotto", "Balkong",
    ]),
  );
  assert.equal(listing.externalId, "180-4-1201");
  assert.equal(listing.title, "Lysviksgatan 89");
  assert.equal(listing.area, "Farsta");
  assert.deepEqual([listing.rent, listing.sqm, listing.rooms, listing.availableFrom], [8765, 72, 3, "2027-02-01"]);
  assert.equal(statedCount("Filter av.\n1087 Träffar"), 1087);
});

test("läser tabellrader från Hässelby Hem och Rikshem", () => {
  const listing = parseTableRow({
    href: "https://x.se/ledigt/detalj/id/5007-0498",
    title: "Carl Bondes väg 38",
    cells: { Område: "Villastaden", Rum: "4", Storlek: "96", Hyra: "11 891", Tillgänglig: "2027-03-01" },
    html: "",
  });
  assert.deepEqual([listing.rent, listing.sqm, listing.rooms, listing.area], [11891, 96, 4, "Villastaden"]);
});

test("läser kort från Heimstaden, Stena och Lundbergs", () => {
  const h = parseHeimstadenCard(
    card("https://heimstaden.com/se/sok-lagenhet/Bro-74m%C2%B2-1460140-1207/", "Sparres Väg 16", [
      "Balkong", "Stockholm - Bro Mälarstad", "Sparres Väg 16", "11 304 kr/månad · 3,5 rum och kök · 74 m²", "Tillgänglig 1 april, 2027",
    ]),
  );
  assert.deepEqual([h.externalId, h.municipality, h.rent, h.rooms, h.sqm, h.availableFrom], ["1460140-1207", "Upplands-Bro", 11304, 3.5, 74, "2027-04-01"]);

  const stenaCard = card("https://minasidor.stenafastigheter.se/privat/ledigt-att-hyra?url=/objekt/cfdd/80710-21301", null, [
    "1 RoK", "Först till kvarn", "Saltsjöbaden", "Fisksätravägen 26A", "Ledig:", "2027-02-01", "34 m²", "9 046 kr/mån",
  ]);
  const s = parseStenaCard(stenaCard);
  assert.ok(isFirstCome(stenaCard));
  assert.deepEqual([s.externalId, s.title, s.area, s.municipality, s.rent, s.sqm], ["80710-21301", "Fisksätravägen 26A", "Saltsjöbaden", "Nacka", 9046, 34]);

  const l = parseLundbergsCard(
    card("https://www.lundbergsfastigheter.se/lediga-lagenheter/sodertalje/e0368f68-8bf8-f111-a2cf-6045bddf525e", "Skogvaktarvägen 2", [
      "Balkong", "Hiss", "Skogvaktarvägen 2", "2 rum och kök・63 m²", "8496 kr/mån",
    ]),
  );
  assert.deepEqual([l.municipality, l.rent, l.rooms, l.sqm, l.features], ["Södertälje", 8496, 2, 63, ["Balkong", "Hiss"]]);
});

const settings: Settings = { private: true, dayIntervalMinutes: 30, nightIntervalMinutes: 120, dayStartsAtHour: 6, dayEndsAtHour: 23, newForHours: 24, disabledSources: [] };
const raw = (externalId: string): RawListing => ({
  externalId, title: `Gatan ${externalId}`, area: "Farsta", municipality: "Stockholm", rooms: 2, sqm: 50, rent: 9000, availableFrom: null, url: `https://x.se/${externalId}`,
});
const at = (hours: number) => new Date(Date.UTC(2027, 0, 1) + hours * 3_600_000);
const ok = (...ids: string[]) => ({ ok: true as const, listings: ids.map(raw) });

test("historik: nytt, borttaget, återkommet och fel", () => {
  const history = emptyHistory(at(0));
  const run = (hours: number, result: Parameters<typeof applyResult>[2]) => applyResult(history, LANDLORDS.wahlin, result, at(hours));
  const view = (hours: number) => toPublicFile(history, [LANDLORDS.wahlin], settings, at(hours));

  assert.deepEqual(run(0, ok("1", "2")), [], "första körningen är inte nyheter");
  assert.equal(view(0).listings.some((l) => l.isNew), false);
  assert.equal(view(0).sources[0]!.lastNewListing, null);

  assert.equal(run(1, ok("1", "2", "3")).length, 1);
  assert.equal(view(1).listings.find((l) => l.title === "Gatan 3")!.isNew, true);
  assert.equal(view(1).sources[0]!.lastNewListing!.title, "Gatan 3");
  assert.equal(view(26).listings.find((l) => l.title === "Gatan 3")!.isNew, false);

  run(2, { ok: false, error: "Timeout" });
  assert.equal(view(2).listings.length, 3, "fel tar inte bort annonser");
  assert.equal(view(2).sources[0]!.status, "error");

  run(3, ok("1", "2"));
  assert.equal(view(3).recentlyRemoved[0]!.title, "Gatan 3");
  assert.equal(view(3).sources[0]!.medianDaysOnline, 0.1);

  assert.equal(run(4, ok("1", "2", "3")).length, 0, "tillbaka inom en vecka är samma publicering");
  assert.equal(view(4).listings.find((l) => l.title === "Gatan 3")!.firstSeenAt, at(1).toISOString());

  run(5, ok());
  assert.equal(view(5).listings.length, 3, "oväntat tom lista måste bekräftas");
  run(6, ok());
  assert.equal(view(6).listings.length, 0);
});

test("schemat följer inställningarna", () => {
  const noon = new Date("2027-01-15T11:00:00Z");
  const night = new Date("2027-01-15T01:00:00Z");
  const ago = (from: Date, minutes: number) => new Date(from.getTime() - minutes * 60_000).toISOString();
  assert.equal(isDue(settings, null, noon).due, true);
  assert.equal(isDue(settings, ago(noon, 15), noon).due, false);
  assert.equal(isDue(settings, ago(noon, 30), noon).due, true);
  assert.equal(isDue(settings, ago(night, 60), night).due, false);
  assert.equal(isDue(settings, ago(night, 120), night).due, true);
});

test("skiljer Stockholms innerstad från stadsdelar med samma namn", () => {
  assert.equal(splitPlace("Södertälje - Östermalm").municipality, "Södertälje");
  assert.deepEqual(splitPlace("Stockholm - Hornstull"), { area: "Hornstull", municipality: "Stockholm" });
  assert.equal(splitPlace("Kungsholmen").municipality, "Stockholm");
});

test("Fahlin: träff först när hemsidan slutar säga att inget är ledigt", () => {
  assert.deepEqual(parseFahlin("Om oss Bostadssökande Vi har tyvärr inga lediga lägenheter för uthyrning. Vill du ändå"), []);
  assert.equal(parseFahlin("Bostadssökande Vi har nu en lägenhet på 2 rum för uthyrning").length, 1);
  assert.throws(() => parseFahlin("Sidan är under ombyggnad"));
});

test("Edslöv: bara nyheter om lediga lägenheter", () => {
  const now = Date.parse("2026-12-25");
  const post = (title: string, text: string, date = "december 17, 2026") => ({ title, text, date, url: "https://www.edslov.se/uncategorized/x/" });
  const hit = parsePosts([post("Ledig lägenhet", "Igeldammsgatan 36, 2 rok, 54 kvm, 9 500 kr.")], now);
  assert.deepEqual([hit[0]?.area, hit[0]?.rooms, hit[0]?.sqm, hit[0]?.rent], ["Kungsholmen", 2, 54, 9500]);
  assert.equal(parsePosts([post("Ledig lägenhet", "Igeldammsgatan 36", "september 4, 2026")], now).length, 0);
  for (const [title, text] of [
    ["Kavaljersstigen", "Det finns fortfarande lediga P-platser och garage på Kavaljersstigen för uthyrning."],
    ["Skebokvarnsvägen 105", "Vi behöver gå in för att laga en stam, berörda lägenheter blir separat aviserade."],
    ["Länktips!", "Hyr du i andra hand hos oss? Olovlig andrahandsuthyrning av lägenheter förekommer."],
  ] as const) assert.equal(parsePosts([post(title, text)], now).length, 0, title);
});
