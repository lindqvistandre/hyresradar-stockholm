import extra from "../../config/extra-landlords.json" with { type: "json" };
import type { AllocationType } from "./types.ts";

export interface Landlord {
  id: string;
  /** Två tecken, a-z och 0-9, unikt. Ingår i sparade bevakningar, så ändra det aldrig. */
  code: string;
  name: string;
  allocationType: AllocationType;
  /** Sidan där lediga lägenheter visas. */
  listingsUrl: string;
  /** Sidan med krav och regler. */
  rulesUrl: string;
  howItWorks: string;
}

/** Hyresvärdar som hämtas automatiskt. Varje id har en adapter i src/adapters/. */
export const LANDLORDS = {
  wahlin: {
    id: "wahlin",
    code: "wa",
    name: "Wåhlin Fastigheter",
    allocationType: "lottning",
    listingsUrl: "https://minasidor.wahlinfastigheter.se/ledigt/lagenhet",
    rulesUrl: "https://wahlinfastigheter.se/hyr-av-oss/sa-har-gor-du/",
    howItWorks:
      "Annonser märkta Bolotto lottas bland alla som anmält intresse. Bolagets övriga annonser går via extern bostadskö och visas inte här.",
  },
  stena: {
    id: "stena",
    code: "st",
    name: "Stena Fastigheter",
    allocationType: "först-till-kvarn",
    listingsUrl: "https://minasidor.stenafastigheter.se/privat/ledigt-att-hyra?city=Stockholm&type=apartments&page=0",
    rulesUrl: "https://www.stenafastigheter.se/bostader/for-dig-som-hyresgast/uthyrningspolicy/",
    howItWorks:
      "Bara lägenheter märkta Först till kvarn visas här. Resten av Stenas lägenheter i Stockholm går via Bostadsförmedlingen.",
  },
  heimstaden: {
    id: "heimstaden",
    code: "he",
    name: "Heimstaden",
    allocationType: "värdens-val",
    listingsUrl: "https://heimstaden.com/se/sok-lagenhet/?text=Stockholm",
    rulesUrl: "https://heimstaden.com/se/soka-lagenhet-vanliga-fragor/",
    howItWorks:
      "Ingen traditionell kö, men hur länge du varit registrerad kan vägas in. Registrera dig därför redan nu, det är gratis.",
  },
  victoriahem: {
    id: "victoriahem",
    code: "vi",
    name: "Victoriahem",
    allocationType: "värdens-val",
    listingsUrl: "https://minasidor.victoriahem.se/ledigt/lagenhet",
    rulesUrl: "https://www.victoriahem.se/sok-ledigt/uthyrningspolicy/",
    howItWorks:
      "Ingen kö. Bolaget väljer fritt bland de sökande. Befintliga hyresgäster har förtur. Borgensman godkänns. Annonser som går via Bostadsförmedlingen visas inte här.",
  },
  lundbergs: {
    id: "lundbergs",
    code: "lu",
    name: "Lundbergs Fastigheter",
    allocationType: "värdens-val",
    listingsUrl: "https://www.lundbergsfastigheter.se/lediga-lagenheter?stad=sodertalje",
    rulesUrl: "https://www.lundbergsfastigheter.se/var-uthyrningsprocess/",
    howItWorks: "Ingen kö. Bolaget matchar lägenheten mot de sökande. Du anmäler dig med BankID.",
  },
  hasselbyhem: {
    id: "hasselbyhem",
    code: "ha",
    name: "Hässelby Hem",
    allocationType: "värdens-val",
    listingsUrl: "https://bostad.hasselbyhem.se/ledigt/lagenhet",
    rulesUrl: "https://hasselbyhem.se/sok-bostad",
    howItWorks:
      "Går inte på kötid. Kräver årsinkomst på minst 4 gånger årshyran, inga betalningsanmärkningar och goda referenser. Godtar inte borgensman, studiemedel eller försörjningsstöd.",
  },
  rikshem: {
    id: "rikshem",
    code: "ri",
    name: "Rikshem Direkt",
    allocationType: "lottning",
    listingsUrl: "https://minasidor.rikshem.se/ledigt/lagenhet",
    rulesUrl: "https://www.rikshem.se/bo-hos-oss/bostadssokande/rikshem-direkt/",
    howItWorks:
      "Bara lägenheter märkta Rikshem Direkt lottas. I länet gäller det Södertälje, resten går via Bostadsförmedlingen. Annonserna ligger ofta ute bara 1–2 dygn.",
  },
  mofab: {
    id: "mofab",
    code: "mo",
    name: "Mofab",
    allocationType: "värdens-val",
    listingsUrl: "https://mofab.se/lediga-fastigheter/",
    rulesUrl: "https://mofab.se/hyresgast/intresseanmalan/",
    howItWorks:
      "Tar bara emot anmälningar när en lägenhet är annonserad. Nya annonser kommer normalt på onsdagar. Hur hyresgästen väljs framgår inte av sidan.",
  },
  edslov: {
    id: "edslov",
    code: "ed",
    name: "Roger Edslöv Fastigheter",
    allocationType: "okänd",
    listingsUrl: "https://www.edslov.se/",
    rulesUrl: "https://www.edslov.se/soka-bostad/",
    howItWorks:
      "Liten värd med hus på bland annat Kungsholmen, på Södermalm och i Sundbyberg. Lediga lägenheter läggs ut som nyheter på hemsidan eller går via Bostadsförmedlingen. Här visas nyheter som ser ut att gälla en ledig lägenhet. Du söker med vanlig post.",
  },
  fahlin: {
    id: "fahlin",
    code: "fa",
    name: "Fahlin Förvaltning",
    allocationType: "okänd",
    listingsUrl: "https://www.fahlinforvaltning.se/",
    rulesUrl: "https://www.fahlinforvaltning.se/",
    howItWorks:
      "Liten värd med bostadshus i Stockholm och Solna. Hemsidan skriver ut när inget är ledigt, och du får en träff här när den texten ändras. Du kan mejla en intresseanmälan redan innan.",
  },
} as const satisfies Record<string, Landlord>;

export type LandlordId = keyof typeof LANDLORDS;

/** Hyresvärd som läggs till i config/extra-landlords.json, utan kod. Se README. */
export interface ExtraLandlord extends Landlord {
  /** Används när annonsen inte anger ort. */
  defaultMunicipality?: string;
  /** Visa bara annonser som innehåller den här texten, till exempel "Bolotto". */
  onlyWithText?: string;
}

export const EXTRA_LANDLORDS = extra as ExtraLandlord[];
export const ALL_LANDLORDS: Landlord[] = [...Object.values(LANDLORDS), ...EXTRA_LANDLORDS];

export interface ManualLandlord {
  name: string;
  owner: "privat" | "kommunal";
  how: string;
  why: string;
  url: string;
  /** Har hus innanför tullarna. */
  innerCity?: true;
}

/** Vägar utan kötid som du behöver kolla själv. */
export const MANUAL_LANDLORDS: ManualLandlord[] = [
  {
    name: "Libeno",
    owner: "privat",
    how: "Familjeägt bolag med hus på Sveavägen 59 och Högbergsgatan 64. Hemsidan säger inget om hur lägenheterna hyrs ut, så mejla eller ring och fråga.",
    why: "Lediga lägenheter visas inte på hemsidan.",
    url: "https://libeno.se/vara-fastigheter/",
    innerCity: true,
  },
  {
    name: "Liljeroth Fastigheter",
    owner: "privat",
    how: "Hyreslägenheter i Stockholm och Sundbyberg, med kontor på Polhemsgatan. Hemsidan säger inget om hur lägenheterna hyrs ut, så mejla och fråga.",
    why: "Lediga lägenheter visas inte på hemsidan.",
    url: "https://liljerothfastigheter.se/vara-fastigheter/",
    innerCity: true,
  },
  {
    name: "Hellströms Förvaltning",
    owner: "privat",
    how: "Litet familjeföretag i Stockholm utan kö. Du mejlar svar på deras frågor. De skriver att lediga lägenheter är ovanliga och att varje anmälan gäller en viss ledig lägenhet.",
    why: "Lediga lägenheter visas inte på hemsidan.",
    url: "https://hellstromsforvaltning.se/intresseanmalan-2/",
  },
  {
    name: "Slättö",
    owner: "privat",
    how: "Först till kvarn, i den ordning ansökningarna kommer in. Mest nyproduktion.",
    why: "Annonserna ligger på HomeQ, som inte tillåter automatisk hämtning.",
    url: "https://slattobostad.se/hyresratter/",
  },
  {
    name: "HomeQ",
    owner: "privat",
    how: "Samlar många privata värdar. De flesta annonser går på köpoäng, en mindre del på först till kvarn eller lottning.",
    why: "HomeQ tillåter inte automatisk hämtning. Skapa en egen bevakning där.",
    url: "https://www.homeq.se/search",
  },
  {
    name: "Teoge",
    owner: "privat",
    how: "Lägenheter med kort varsel går till en intressepool, där sökande väljs ut genom urval eller lottning.",
    why: "Lediga lägenheter visas inte öppet. Anmäl dig till poolen.",
    url: "https://www.teoge.se/bostadssokande",
  },
  {
    name: "Väsbyhem Bolotto",
    owner: "kommunal",
    how: "Lottar ut vissa lägenheter med snabb inflyttning i Upplands Väsby.",
    why: "Kommunalt bolag, så det ingår inte i bevakningen.",
    url: "https://www.vasbyhem.se/artikel/sa-har-soker-du-bostad",
  },
  {
    name: "Botkyrkabyggen Bostad-Bums",
    owner: "kommunal",
    how: "Först till kvarn. Du måste stå i deras kö, men poängen spelar ingen roll.",
    why: "Kommunalt bolag, så det ingår inte i bevakningen.",
    url: "https://www.botkyrkabyggen.se/artikel/bostad-bums",
  },
  {
    name: "Nynäshamnsbostäder",
    owner: "kommunal",
    how: "Först till kvarn på lägenheter med omgående inflyttning.",
    why: "Kommunalt bolag, så det ingår inte i bevakningen.",
    url: "https://www.nynasbo.se/forst-till-kvarn-lagenheter/",
  },
];
