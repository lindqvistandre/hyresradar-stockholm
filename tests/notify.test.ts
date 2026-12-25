import assert from "node:assert/strict";
import { test } from "node:test";
import { applyMail, emptyBook, leaveTokenOf, lockBook, mailsFor, openBook, relaySecretOf, welcomeMail } from "../src/scraper/mail.ts";
import { accessOf, applyUpdates, decrypt, encrypt, notificationsFor, type Subscriptions } from "../src/scraper/telegram.ts";
import { pack, type RelayMessage, unpack } from "../src/shared/relay.ts";
import { type Criteria, decode, encode, matches, MAX_CODE, NO_CRITERIA } from "../src/shared/criteria.ts";
import { ALL_LANDLORDS } from "../src/shared/landlords.ts";
import { INNER_CITY, PLACE_CHOICES } from "../src/shared/places.ts";
import { pickPlaces } from "../src/web/filters.ts";
import type { Listing } from "../src/shared/types.ts";

const listing = (patch: Partial<Listing> = {}): Listing => ({
  id: "a", sourceId: "wahlin", sourceName: "Wåhlin Fastigheter", allocationType: "lottning", title: "Lysviksgatan 89", area: "Farsta",
  municipality: "Stockholm", rooms: 3, sqm: 72, rent: 8765, availableFrom: "2027-02-01", applyBy: "2027-01-05", features: [], note: null,
  url: "https://x.se/1", firstSeenAt: "2027-01-01T00:00:00Z", lastSeenAt: "2027-01-01T00:00:00Z", removedAt: null, baseline: false, isNew: true, ...patch,
});
const full: Criteria = { text: "Hökarängen, Farsta", sources: ["wahlin", "stena"], municipalities: ["Stockholm", "Österåker"], allocation: ["lottning"], maxRent: 12500, minRooms: 2, minSqm: 45 };

test("koden går fram och tillbaka och får plats i en Telegram-länk", () => {
  for (const c of [NO_CRITERIA, full, { ...NO_CRITERIA, sources: ALL_LANDLORDS.map((l) => l.id), municipalities: PLACE_CHOICES, maxRent: 999_999, minSqm: 999 }]) {
    const code = encode(c);
    assert.match(code, /^[A-Za-z0-9_-]+$/);
    assert.deepEqual(decode(code), { ...c, municipalities: PLACE_CHOICES.filter((m) => c.municipalities.includes(m)) });
  }
  assert.ok(encode(full).length <= MAX_CODE);
  for (const bad of ["", "hej", "2-0-0-0-0-0--", "1-0-0-0-0-0-zz-", "1-0-0-0-0-0--%%%", `1-0-0-0-0-0--${"a".repeat(80)}`]) assert.equal(decode(bad), null, bad);
});

test("varje hyresvärd har en unik tvåteckenskod", () => {
  assert.ok(ALL_LANDLORDS.every((l) => /^[a-z0-9]{2}$/.test(l.code)));
  assert.equal(new Set(ALL_LANDLORDS.map((l) => l.code)).size, ALL_LANDLORDS.length);
  assert.equal(new Set(ALL_LANDLORDS.map((l) => l.id)).size, ALL_LANDLORDS.length);
});

test("kraven filtrerar rätt", () => {
  assert.ok(matches(listing(), full));
  assert.ok(matches(listing(), { ...NO_CRITERIA, text: "nacka, farsta" }));
  for (const patch of [{ rent: 12501 }, { sqm: 44 }, { rooms: 1 }, { sourceId: "mofab" }, { municipality: "Nacka" }, { allocationType: "värdens-val" as const }, { area: "Sätra" }])
    assert.equal(matches(listing(patch), full), false, JSON.stringify(patch));
  assert.ok(matches(listing({ rent: null, sqm: null, rooms: null }), full), "saknade uppgifter ska inte dölja lägenheten");
});

const SITE = "https://sida.se/";
let next = 1;
const say = (text: string, id = 7) => ({ update_id: next++, message: { chat: { id, type: "private" }, text } });

test("boten sparar, visar och tar bort bevakningar", () => {
  const subs: Subscriptions = {};
  const talk = (...texts: string[]) => applyUpdates(subs, texts.map((t) => say(t)), [listing()], SITE).map((r) => r.text);
  assert.match(talk(`/start ${encode(full)}`)[0]!, /Just nu finns 1 som matchar/);
  assert.match(talk(`/start ${encode(full)}`)[0]!, /redan/);
  assert.match(talk("/start trasig")[0]!, /gick inte att läsa/);
  talk(`/start ${encode(NO_CRITERIA)}`);
  assert.equal(subs["7"]!.length, 2);
  assert.match(talk("/lista")[0]!, /1\. sökord Hökarängen, Farsta/);
  talk("/bort 1");
  assert.deepEqual(subs["7"], [encode(NO_CRITERIA)]);
  talk("/stopp");
  assert.deepEqual(subs, {});
  subs["7"] = [encode(full)];
  applyUpdates(subs, [{ update_id: 99, my_chat_member: { chat: { id: 7 }, new_chat_member: { status: "kicked" } } }], [], SITE);
  assert.deepEqual(subs, {}, "den som blockerar boten raderas");
});

test("på en låst sida släpper boten bara in den som har en länk därifrån", () => {
  const access = accessOf("token");
  assert.match(access, /^[A-Za-z0-9]{8}$/);
  const subs: Subscriptions = {};
  const talk = (text: string) => applyUpdates(subs, [say(text)], [listing()], SITE, access)[0]!.text;
  for (const text of ["hej", "/start", "/lista", `/start ${encode(full)}`]) assert.match(talk(text), /privat/);
  assert.deepEqual(subs, {});
  assert.match(talk(`/start ${access}${encode(full)}`), /Klart/);
  assert.deepEqual(subs["7"], [encode(full)]);
  assert.match(talk("/lista"), /1\./);
  talk(`/start ${encode(NO_CRITERIA)}`);
  assert.equal(subs["7"]!.length, 1);
  assert.ok((access + encode(full)).length <= MAX_CODE);
});

test("notiser: en per lägenhet, först till kvarn först, många slås ihop", () => {
  const subs = { "7": [encode(NO_CRITERIA), encode(full)], "8": [encode({ ...NO_CRITERIA, maxRent: 5000 })] };
  const first = listing({ id: "b", title: "Fisksätravägen 1", allocationType: "först-till-kvarn" });
  const out = notificationsFor(subs, [listing(), first], SITE);
  assert.equal(out.length, 2);
  assert.match(out[0]!.text, /Fisksätravägen 1/);
  const many = notificationsFor(subs, Array.from({ length: 20 }, (_, i) => listing({ id: String(i) })), SITE);
  assert.equal(many.length, 9);
  assert.match(many[8]!.text, /Och 12 till/);
});

test("prenumerationer krypteras med botens nyckel", () => {
  const data = encrypt({ "123456789": ["x"] }, "token-a");
  assert.equal(Buffer.from(data, "base64").toString("latin1").includes("123456789"), false);
  assert.deepEqual(decrypt(data, "token-a"), { "123456789": ["x"] });
  assert.throws(() => decrypt(data, "token-b"));
});

test("mejl: anmälan, ändring, notis och avslut", async () => {
  const pw = "abcd efgh ijkl mnop";
  const secret = relaySecretOf(pw);
  const send = async (id: string, message: RelayMessage) => ({ id, message: await unpack(await pack(message, secret), secret) });
  const book = emptyBook();
  const cheap = encode({ ...NO_CRITERIA, maxRent: 5000 });
  const all = encode(NO_CRITERIA);
  const join = (address: string, code: string): RelayMessage => ({ type: "join", address, code, at: 1 });

  assert.deepEqual(applyMail(book, [await send("1", join(" Anna@X.se ", cheap)), await send("2", join("a@x.se,b@x.se", all)), await send("3", join("c@x.se", "trasig"))], pw, 1000), ["anna@x.se"]);
  assert.deepEqual(applyMail(book, [await send("1", join("anna@x.se", cheap))], pw, 1000), [], "samma meddelande behandlas en gång");
  assert.deepEqual(mailsFor(book, [listing()], pw, SITE), [], "för dyr");
  assert.deepEqual(applyMail(book, [await send("4", join("anna@x.se", all))], pw, 1000), ["anna@x.se"], "ny anmälan ersätter");
  const [mail] = mailsFor(book, [listing()], pw, SITE);
  assert.match(mail!.subject, /Lysviksgatan 89, Farsta/);
  assert.match(welcomeMail("anna@x.se", all, pw, SITE, [listing()]).text, /Just nu finns 1 som matchar/);

  const locked = lockBook(book, pw);
  assert.deepEqual(openBook(locked, "abcdefghijklmnop"), book, "mellanslag i applösenordet spelar ingen roll");
  assert.throws(() => openBook(locked, "fel"));

  const token = mail!.text.match(/#avsluta=[^.]+\.(\S+)/)![1]!;
  assert.equal(token, leaveTokenOf(pw, "anna@x.se"));
  applyMail(book, [await send("5", { type: "leave", token, at: 1 })], pw, 1000);
  assert.deepEqual(book.subscribers, {});
  assert.equal(await unpack(await pack(join("a@x.se", all), "annan hemlighet"), secret), null);
  assert.equal(await unpack("skräp", secret), null);
});

test("innerstan går att välja, hel eller i delar", () => {
  const at = (area: string, places: string[], municipality: string | null = "Stockholm") => matches(listing({ area, municipality }), { ...NO_CRITERIA, municipalities: places });
  for (const area of ["Södermalm", "Hornstull", "Östermalm", "S:t Eriksplan", "Gärdet", "City", "Stockholms innerstad", "Vasastaden"]) assert.ok(at(area, [INNER_CITY]), area);
  for (const area of ["Farsta", "Villastaden", "Hammarby Sjöstad", "Rinkeby"]) assert.equal(at(area, [INNER_CITY]), false, area);
  assert.ok(at("Medborgarplatsen", ["Södermalm"]));
  assert.equal(at("Östermalm", ["Södermalm"]), false);
  assert.equal(at("Östermalm", [INNER_CITY], "Södertälje"), false);
  assert.ok(at("Stockholm", ["Östermalm"]), "okänt läge ska inte döljas");
  assert.ok(at("Råsunda", [INNER_CITY, "Solna"], "Solna"));
  assert.ok(at("Södermalm", ["Stockholm"]));
  const search = (text: string, area: string) => matches(listing({ area }), { ...NO_CRITERIA, text });
  assert.ok(search("Hornstull", "Södermalm"));
  assert.equal(search("Hornstull", "Mariatorget"), false);
  assert.equal(search("Hornstull", "Farsta"), false);
});

test("gamla koder betyder samma sak som förut", () => {
  assert.deepEqual(decode("1-0-0-0-0-0--")?.municipalities, []);
  assert.deepEqual(decode(`1-0-0-0-0-${(2 ** 15 + 2 ** 25).toString(36)}--`)?.municipalities, ["Stockholm", "Österåker"]);
});

test("senaste platsvalet ersätter det som krockar", () => {
  assert.deepEqual(pickPlaces(["Stockholm", "Nacka"], ["Stockholm", "Nacka", "Södermalm"]), ["Nacka", "Södermalm"]);
  assert.deepEqual(pickPlaces(["Södermalm"], ["Södermalm", INNER_CITY]), [INNER_CITY]);
  assert.deepEqual(pickPlaces(["Södermalm"], ["Södermalm", "Östermalm"]), ["Södermalm", "Östermalm"]);
});
