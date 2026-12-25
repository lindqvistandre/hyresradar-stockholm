export interface Contact {
  id: string;
  name: string;
  /** Var husen ligger. */
  place: string;
  /** Hur man hör av sig, enligt värdens egen sida. */
  how: string;
  email?: string;
  phone?: string;
  /** Postadress, för den som bara tar emot brev. */
  post?: string;
  url: string;
  /** Värden vill ha svar på sina egna frågor. */
  format?: "hellstroms";
  own?: true;
}

/** Små värdar som sällan annonserar. Uppgifterna är hämtade från deras egna sidor 25 december 2026. */
export const CONTACTS: Contact[] = [
  {
    id: "libeno",
    name: "Libeno",
    place: "Sveavägen 59 och Högbergsgatan 64",
    how: "Hemsidan säger inget om hur lägenheterna hyrs ut. Fråga hur de gör.",
    email: "libeno@libeno.se",
    phone: "08-395 560",
    url: "https://libeno.se/vara-fastigheter/",
  },
  {
    id: "liljeroth",
    name: "Liljeroth Fastigheter",
    place: "Polhemsgatan 20, Tomtebogatan 4 och Sundbyberg",
    how: "Drygt 100 lägenheter. Hemsidan säger inget om hur de hyrs ut. Fråga hur de gör.",
    email: "info@liljerothfastigheter.se",
    phone: "070-860 03 83",
    url: "https://liljerothfastigheter.se/vara-fastigheter/",
  },
  {
    id: "hellstroms",
    name: "Hellströms Förvaltning",
    place: "Stockholm",
    how: "Vill ha svar på sina frågor i första mejlet, och brevet här följer dem. De har ingen kö och säger att lediga lägenheter är ovanliga.",
    email: "intresse@hellstromsforvaltning.se",
    phone: "08-666 01 07",
    url: "https://hellstromsforvaltning.se/intresseanmalan-2/",
    format: "hellstroms",
  },
  {
    id: "fahlin",
    name: "Fahlin Förvaltning",
    place: "Stockholm och Solna",
    how: "Tar emot intresseanmälan även när inget är ledigt. Skriv vem du är och i vilket område du söker. Bygger även i Slakthusområdet.",
    email: "intresse@fahlinforvaltning.se",
    phone: "08-21 64 01",
    url: "https://www.fahlinforvaltning.se/",
  },
  {
    id: "edslov",
    name: "Roger Edslöv Fastigheter",
    place: "Bland annat Igeldammsgatan, Borgmästargatan och Sundbyberg",
    how: "Tar bara emot förfrågningar med vanligt brev. Kopiera texten och skriv ut den.",
    post: "Roger Edslöv Fastigheter, Enevägen 32, 163 45 Spånga",
    url: "https://www.edslov.se/soka-bostad/",
  },
  {
    id: "teoge",
    name: "Teoge",
    place: "Västerort, norrort och söderort",
    how: "Har en intressepool för lägenheter som hyrs ut med kort varsel. Anmäl dig i formuläret, de tar inte emot förfrågningar på annat sätt. Du får inte redan ha en egen hyresrätt i första hand eller äga din bostad.",
    url: "https://www.teoge.se/bostadssokande",
  },
  {
    id: "ericsson",
    name: "Lennart Ericsson Fastigheter",
    place: "Stockholm, Solna, Lidingö, Nacka och Huddinge",
    how: "Hemsidan säger inget om hur lägenheterna hyrs ut. Hyresadministratören svarar vardagar 9–11, knappval 2.",
    email: "info@lennartericsson.se",
    phone: "08-743 62 00",
    url: "https://www.lennartericsson.se/om-oss/kontakta-oss",
  },
  {
    id: "mandel",
    name: "Mandel Fastigheter",
    place: "Gubbängen, Skrinvägen 15–25",
    how: "Ett 40-tal lägenheter, mest tvåor på 54 m². Hemsidan säger inget om hur de hyrs ut. Fråga hur de gör.",
    email: "info@mandel.se",
    phone: "08-601 29 10",
    url: "https://www.mandel.se/gubbangen/",
  },
];
