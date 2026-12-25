import type { Listing } from "./types.ts";

/** Hushållets ekonomi i kronor per månad. */
export interface Finances {
  gross: number | null;
  net: number | null;
  adults: 1 | 2;
  children: number;
}

/** gross: inkomst före skatt som ett antal gånger hyran. left: vad som ska finnas kvar efter skatt och hyra. */
export type IncomeRule =
  | { type: "gross"; times: number }
  | { type: "left"; one: number; two: number; child: number }
  | { type: "none"; text: string };

interface Policy {
  rule: IncomeRule;
  /** Sidan där kravet står. Läst 25 december 2026. */
  url: string;
  extra?: string;
  /** Andra regler i vissa kommuner. */
  elsewhere?: { municipalities: string[]; rule: IncomeRule };
}

const POLICIES: Record<string, Policy> = {
  wahlin: {
    rule: { type: "left", one: 9700, two: 16_500, child: 2900 },
    url: "https://wahlinfastigheter.se/hyr-av-oss/uthyrningspolicy/",
    extra: "Två inkomster får räknas ihop först när ni bott ihop i minst 12 månader. Inkomsten ska komma från arbete eller pension i Sverige.",
  },
  stena: {
    rule: { type: "gross", times: 3 },
    url: "https://www.stenafastigheter.se/bostader/for-dig-som-hyresgast/uthyrningspolicy/",
    extra: "Även a-kassa, pension, studiemedel och bostadsbidrag räknas.",
  },
  heimstaden: {
    rule: { type: "gross", times: 3 },
    url: "https://heimstaden.com/se/blanketter/uthyrningspolicy/",
    extra: "Det är en riktlinje. Bostadsbidrag räknas med.",
  },
  victoriahem: {
    rule: { type: "gross", times: 3 },
    url: "https://www.victoriahem.se/sok-ledigt/uthyrningspolicy/uthyrningspolicy-stockholm/",
    extra: "I Södertälje och Nynäshamn räknar bolaget i stället på vad som är kvar när hyran är betald: cirka 9 000 kr för en vuxen, 15 000 kr för två och 4 000 kr per barn.",
    elsewhere: { municipalities: ["Södertälje", "Nynäshamn"], rule: { type: "left", one: 9000, two: 15_000, child: 4000 } },
  },
  hasselbyhem: {
    rule: { type: "gross", times: 4 },
    url: "https://hasselbyhem.se/sok-bostad",
    extra: "Studiemedel och försörjningsstöd räknas inte, och borgensman godtas inte.",
  },
  rikshem: {
    rule: { type: "none", text: "Räknar på vad som är kvar efter hyran, utifrån Kronofogdens normalbelopp. Ingen fast gräns anges." },
    url: "https://www.rikshem.se/bo-hos-oss/bostadssokande/uthyrningspolicy/",
  },
  lundbergs: {
    rule: { type: "none", text: "Du ska klara hyran över tid. Ingen fast gräns anges." },
    url: "https://www.lundbergsfastigheter.se/om-oss/uthyrningspolicy",
  },
};

export const policyOf = (sourceId: string): Policy | null => POLICIES[sourceId] ?? null;

const kr = (value: number) => `${Math.round(value).toLocaleString("sv-SE")} kr`;

export function ruleText(rule: IncomeRule): string {
  if (rule.type === "gross") return `Inkomst före skatt på minst ${rule.times} gånger hyran.`;
  if (rule.type === "left") return `Kvar efter skatt och hyra: ${kr(rule.one)} för en vuxen, ${kr(rule.two)} för två, plus ${kr(rule.child)} per barn.`;
  return rule.text;
}

export interface Verdict {
  ok: boolean;
  /** Inkomst per månad som krävs. */
  needed: number;
  kind: "före skatt" | "efter skatt";
}

const leftFor = (rule: Extract<IncomeRule, { type: "left" }>, f: Finances) => (f.adults === 2 ? rule.two : rule.one) + rule.child * f.children;

/** Null när hyran, kravet eller inkomsten saknas. */
export function checkIncome(l: Pick<Listing, "sourceId" | "rent" | "municipality">, f: Finances): Verdict | null {
  const policy = policyOf(l.sourceId);
  if (!policy || !l.rent) return null;
  const rule = policy.elsewhere?.municipalities.includes(l.municipality ?? "") ? policy.elsewhere.rule : policy.rule;
  if (rule.type === "gross") return f.gross ? { ok: f.gross >= rule.times * l.rent, needed: rule.times * l.rent, kind: "före skatt" } : null;
  if (rule.type === "left") {
    const needed = l.rent + leftFor(rule, f);
    return f.net ? { ok: f.net >= needed, needed, kind: "efter skatt" } : null;
  }
  return null;
}

/** Högsta hyran man klarar enligt regeln. */
export function maxRent(rule: IncomeRule, f: Finances): number | null {
  if (rule.type === "gross") return f.gross ? Math.floor(f.gross / rule.times) : null;
  if (rule.type === "left") return f.net ? Math.max(0, f.net - leftFor(rule, f)) : null;
  return null;
}
