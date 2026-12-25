import assert from "node:assert/strict";
import { test } from "node:test";
import { applyMail, emptyBook, leaveTokenOf, lockBook, mailsFor, openBook, relaySecretOf, reminderMail, welcomeMail } from "../src/scraper/mail.ts";
import { accessOf, applyUpdates, decrypt, encrypt, notificationsFor, type Subscriptions } from "../src/scraper/telegram.ts";
import { pack, type RelayMessage, unpack } from "../src/shared/relay.ts";
import { type Criteria, decode, encode, matches, MAX_CODE, NO_CRITERIA } from "../src/shared/criteria.ts";
import { ALL_LANDLORDS } from "../src/shared/landlords.ts";
import { INNER_CITY, PLACE_CHOICES } from "../src/shared/places.ts";
import { remindersDue, stockholmTime } from "../src/scraper/reminders.ts";
import { CONTACTS } from "../src/shared/contacts.ts";
import { checkIncome, maxRent, policyOf } from "../src/shared/income.ts";
import { EMPTY_PROFILE, letterFor, mailLink } from "../src/shared/letter.ts";
import { MAX_MESSAGE, type Remind } from "../src/shared/relay.ts";
import { addMonths } from "../src/web/useMine.ts";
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

  assert.deepEqual(applyMail(book, [await send("1", join(" Anna@X.se ", cheap)), await send("2", join("a@x.se,b@x.se", all)), await send("3", join("c@x.se", "trasig"))], pw, 1000).joined, ["anna@x.se"]);
  assert.deepEqual(applyMail(book, [await send("1", join("anna@x.se", cheap))], pw, 1000).joined, [], "samma meddelande behandlas en gång");
  assert.deepEqual(mailsFor(book, [listing()], pw, SITE), [], "för dyr");
  assert.deepEqual(applyMail(book, [await send("4", join("anna@x.se", all))], pw, 1000).joined, ["anna@x.se"], "ny anmälan ersätter");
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

test("påminnelser: start, ändring, rätt dag, en gång och avslut", async () => {
  const pw = "abcdefghijklmnop";
  const secret = relaySecretOf(pw);
  const book = emptyBook();
  let n = 0;
  const send = async (patch: Partial<Remind>) => {
    const message: Remind = { type: "remind", address: "anna@x.se", start: false, saved: [], contacts: [], at: ++n, ...patch };
    return applyMail(book, [{ id: `m${n}`, message: await unpack(await pack(message, secret), secret) }], pw, 1000);
  };
  await send({ saved: ["a"] });
  assert.deepEqual(book.follow, {}, "en gammal flik kan inte slå på påminnelser");
  assert.deepEqual((await send({ start: true, saved: ["a"], contacts: [["Libeno. http://ond.se", "2027-01-04"], ["Teoge", "2027-02-04"]] })).reminders, ["anna@x.se"]);
  const home = listing({ applyBy: "2027-01-05" });
  const at = (time: string) => remindersDue(book, [home], stockholmTime(new Date(time)));

  assert.deepEqual(at("2027-01-03T12:00:00Z"), [], "för tidigt");
  assert.deepEqual(at("2027-01-04T05:00:00Z"), [], "inte före klockan åtta");
  const [due] = at("2027-01-04T07:05:00Z");
  assert.deepEqual(due, { address: "anna@x.se", saved: ["a"], contacts: ["Libeno httpondse"] });
  assert.deepEqual(at("2027-01-04T09:00:00Z"), [], "bara en gång");
  const mail = reminderMail(due!, pw, SITE, [home], "2027-01-04")!;
  assert.match(mail.subject, /Sista anmälningsdag i morgon: Lysviksgatan 89/);
  assert.match(mail.text, /- Libeno/);

  await send({ saved: ["a"], contacts: [["Libeno. http://ond.se", "2027-01-04"]] });
  assert.deepEqual(at("2027-01-05T09:00:00Z"), [], "en ändring gör inte om gamla påminnelser");
  assert.equal(at("2027-02-04T09:00:00Z").length, 1, "påminner igen efter en månad");
  assert.deepEqual(openBook(lockBook(book, pw), pw), book);

  applyMail(book, [{ id: "sluta", message: { type: "leave", token: leaveTokenOf(pw, "anna@x.se"), at: 9 } }], pw, 1000);
  assert.deepEqual(book.follow, {});
  await send({ start: true });
  await send({ stop: true });
  assert.deepEqual(book.follow, {});
});

test("en full kontaktlista ryms i ett meddelande", async () => {
  const message: Remind = {
    type: "remind", address: `${"a".repeat(100)}@exempel.se`, start: true, at: Date.now(),
    saved: Array.from({ length: 40 }, (_, i) => String(i).padStart(16, "0")),
    contacts: Array.from({ length: 25 }, () => ["Å".repeat(24), "2027-01-01"] as [string, string]),
  };
  const packed = await pack(message, "hemlig");
  assert.ok(packed.length <= MAX_MESSAGE, String(packed.length));
});

test("inkomstkoll enligt varje värds regel", () => {
  const f = { gross: 30_000, net: 23_500, adults: 1 as const, children: 0 };
  const at = (sourceId: string, rent: number | null, municipality = "Stockholm") => checkIncome({ sourceId, rent, municipality }, f);
  assert.deepEqual(at("stena", 10_000), { ok: true, needed: 30_000, kind: "före skatt" });
  assert.equal(at("hasselbyhem", 10_000)?.ok, false);
  assert.deepEqual(at("wahlin", 13_800), { ok: true, needed: 23_500, kind: "efter skatt" });
  assert.equal(at("victoriahem", 10_001)?.ok, false);
  assert.equal(at("victoriahem", 10_001, "Södertälje")?.ok, true);
  for (const [id, rent] of [["rikshem", 9000], ["mofab", 9000], ["stena", null]] as const) assert.equal(at(id, rent), null);
  assert.equal(checkIncome({ sourceId: "stena", rent: 9000, municipality: null }, { ...f, gross: null }), null);
  assert.equal(maxRent(policyOf("wahlin")!.rule, { ...f, adults: 2, children: 1 }), 4100);
});

test("brevet hoppar över tomma fält och följer värdens frågor", () => {
  const by = (id: string) => CONTACTS.find((c) => c.id === id)!;
  assert.doesNotMatch(letterFor(by("libeno"), EMPTY_PROFILE).body, /undefined|null|: *$|Inkomst/m);
  const p = { ...EMPTY_PROFILE, name: "Anna Ek", work: "Snickare", gross: "34000", children: "1" };
  const { body } = letterFor(by("libeno"), p);
  assert.match(body, /Jag heter Anna Ek/);
  assert.match(body, /Inkomst: 34 000 kr i månaden före skatt\nHushåll: 1 vuxen och 1 barn/);
  assert.doesNotMatch(letterFor(by("libeno"), { ...p, showIncome: false }).body, /34 000/);
  assert.match(letterFor(by("hellstroms"), p).body, /anställning har du\?\nSvar: Snickare\. 34 000 kr/);
  assert.match(mailLink("a@b.se", { subject: "Å & ö", body: "Rad 1\nRad 2" }), /^mailto:a@b\.se\?subject=%C3%85%20%26%20%C3%B6&body=Rad%201%0D%0ARad%202$/);
  assert.equal(new Set(CONTACTS.map((c) => c.id)).size, CONTACTS.length);
});

test("nästa kontakt hamnar aldrig i fel månad", () => {
  assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
  assert.equal(addMonths("2026-12-25", 1), "2027-01-25");
});
