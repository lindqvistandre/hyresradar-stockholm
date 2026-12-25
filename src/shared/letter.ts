import type { Contact } from "./contacts.ts";

/** Uppgifter till intresseanmälan. De stannar i webbläsaren. */
export interface Profile {
  name: string;
  phone: string;
  email: string;
  address: string;
  about: string;
  work: string;
  gross: string;
  net: string;
  adults: "1" | "2";
  children: string;
  home: string;
  reason: string;
  stay: string;
  pets: string;
  reference: string;
  areas: string;
  rooms: string;
  maxRent: string;
  moveIn: string;
  /** Ta med inkomsten i brevet. */
  showIncome: boolean;
  /** Egen text som ersätter den färdiga. */
  custom: string | null;
}

export const EMPTY_PROFILE: Profile = {
  name: "", phone: "", email: "", address: "", about: "", work: "", gross: "", net: "", adults: "1", children: "", home: "", reason: "", stay: "",
  pets: "", reference: "", areas: "", rooms: "", maxRent: "", moveIn: "", showIncome: true, custom: null,
};

const kr = (value: string) => `${Number(value).toLocaleString("sv-SE").replace(/\s/g, " ")} kr`;
const amount = (value: string) => Number(value) > 0;

function household(p: Profile): string {
  const children = Math.round(Number(p.children)) || 0;
  return `${p.adults === "2" ? "2 vuxna" : "1 vuxen"}${children > 0 ? ` och ${children} barn` : ""}`;
}
const income = (p: Profile) => (p.showIncome && amount(p.gross) ? `${kr(p.gross)} i månaden före skatt${p.adults === "2" ? ", för hushållet" : ""}` : "");
const wish = (p: Profile) => [p.rooms, amount(p.maxRent) && `högst ${kr(p.maxRent)} i månaden`].filter(Boolean).join(", ");

export function standardLetter(p: Profile): string {
  const facts: [string, string][] = [
    ["Arbete", p.work],
    ["Inkomst", income(p)],
    ["Hushåll", household(p)],
    ["Bor i dag", p.home],
    ["Varför jag söker", p.reason],
    ["Söker", wish(p)],
    ["Kan flytta in", p.moveIn],
    ["Husdjur och rökning", p.pets],
    ["Referens", p.reference],
  ];
  return [
    "Hej!",
    `${p.name ? `Jag heter ${p.name} och söker` : "Jag söker"} en hyresrätt${p.areas ? ` i ${p.areas}` : ""}. Har ni något ledigt nu eller på gång? Berätta annars gärna hur ni hyr ut era lägenheter.`,
    p.about,
    facts.filter(([, value]) => value.trim()).map(([label, value]) => `${label}: ${value.trim()}`).join("\n"),
    "Jag skickar gärna intyg på anställning och inkomst om det blir aktuellt.",
    ["Med vänliga hälsningar", p.name, p.phone, p.email].filter(Boolean).join("\n"),
  ].filter((part) => part.trim()).join("\n\n");
}

/** Frågorna står på https://hellstromsforvaltning.se/intresseanmalan-2/ */
function hellstroms(p: Profile): string {
  const contact = [p.name, p.phone, p.address].filter(Boolean).join(", ");
  const groups: [string, [string, string][]][] = [
    ["Om dig", [["Person- och kontaktuppgifter", contact], ["Berätta gärna lite om dig själv, vem är du?", p.about]]],
    ["Om dig och ditt boende", [
      ["Vilken form av bostad har du idag?", p.home],
      ["Varför söker du ny bostad?", p.reason],
      ["Hur många personer är tänkt att bo i lägenheten?", household(p)],
      ["Vad arbetar du med idag och vilken typ av anställning har du?", [p.work, income(p)].filter(Boolean).join(". ")],
      ["Hur länge ser du framför dig att du vill bo kvar?", p.stay],
      ["Hur skulle du beskriva dig själv som boende och granne?", ""],
      ["Har du några husdjur eller röker du?", p.pets],
    ]],
    ["Om ditt behov", [
      ["Vilken storlek letar du efter?", p.rooms],
      ["Vilken ungefärlig hyresnivå letar du efter?", amount(p.maxRent) ? `Högst ${kr(p.maxRent)} i månaden` : ""],
      ["När skulle du kunna flytta in?", p.moveIn],
    ]],
    ["Tidigare boende", [["Har du hyrt bostad tidigare?", p.reference]]],
  ];
  return groups.map(([title, rows]) => `${title}\n\n${rows.map(([question, answer]) => `${question}\nSvar: ${answer}`).join("\n\n")}`).join("\n\n\n");
}

export function letterFor(contact: Contact, p: Profile): { subject: string; body: string } {
  return {
    subject: `Intresseanmälan${p.name ? ` – ${p.name}` : ""}`,
    body: contact.format === "hellstroms" ? hellstroms(p) : (p.custom ?? standardLetter(p)),
  };
}

export const mailLink = (to: string, letter: { subject: string; body: string }) =>
  `mailto:${to}?subject=${encodeURIComponent(letter.subject)}&body=${encodeURIComponent(letter.body.replace(/\n/g, "\r\n"))}`;

/** Det viktigaste som saknas innan man skickar. */
export function missing(p: Profile): string[] {
  return [
    !p.name && "namn", !(p.phone || p.email) && "telefon eller e-post", !p.work && "arbete", !p.home && "hur du bor i dag", !p.rooms && "storlek",
  ].filter((x): x is string => Boolean(x));
}
