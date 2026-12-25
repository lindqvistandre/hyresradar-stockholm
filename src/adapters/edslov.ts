import type { LandlordAdapter, RawListing } from "./types.ts";
import { clean, parseDate, parseRent, parseRooms, parseSqm } from "../scraper/parse.ts";
import { LANDLORDS } from "../shared/landlords.ts";

export interface Post {
  title: string;
  date: string;
  text: string;
  url: string;
}

const MAX_AGE_DAYS = 45;
const HOME = "(?:lägenhet\\p{L}*|hyresrätt\\p{L}*|etta|tvåa|trea|fyra|\\d\\s*rok)";
const FREE = "(?:ledig\\p{L}*|hyra ut|hyrs ut|hyr ut|uthyres|uthyrning)";
/** Orden ska stå nära varandra i samma mening, annars träffar även nyheter om reparationer. */
const VACANCY = new RegExp(`${FREE}[^.!?]{0,40}(?<!\\p{L})${HOME}(?!\\p{L})|(?<!\\p{L})${HOME}(?!\\p{L})[^.!?]{0,40}${FREE}`, "iu");
const OTHER = /andra\s?hand|garage|p-plats|parkering|förråd|lokal(?:er)?\b/i;

/** Hus som nämnts på hemsidan, så att annonsen hamnar i rätt område. */
const STREETS: [RegExp, string, string][] = [
  [/igeldammsgatan/i, "Kungsholmen", "Stockholm"],
  [/borgmästargatan/i, "Södermalm", "Stockholm"],
  [/järnvägsgatan/i, "Sundbyberg", "Sundbyberg"],
  [/kavaljersstigen/i, "Hässelby", "Stockholm"],
];

/** "december 17, 2026" → ISO-datum. */
const postDate = (text: string) => parseDate(clean(text).replace(/^([a-zåäö]+)\s+(\d{1,2}),?\s+(\d{4})$/i, "$2 $1 $3")) ?? "";

export function parsePosts(posts: Post[], now: number): RawListing[] {
  return posts
    .filter((post) => {
      const text = `${post.title}. ${post.text}`;
      const age = (now - Date.parse(postDate(post.date))) / 86_400_000;
      return age <= MAX_AGE_DAYS && VACANCY.test(text) && !OTHER.test(text);
    })
    .map((post) => {
      const text = `${post.title}\n${post.text}`;
      const [, area, municipality] = STREETS.find(([street]) => street.test(text)) ?? [null, "Stockholm", "Stockholm"];
      return {
        externalId: new URL(post.url).pathname,
        title: clean(post.title),
        area,
        municipality,
        rooms: parseRooms(text),
        sqm: parseSqm(text),
        rent: parseRent(text),
        availableFrom: null,
        note: "Hittad bland värdens nyheter. Kontrollera att den gäller en ledig lägenhet. Ansökan skickas med vanlig post.",
        url: post.url,
      };
    });
}

export const edslov: LandlordAdapter = {
  id: "edslov",
  async scrape(ctx) {
    await ctx.page.goto(LANDLORDS.edslov.listingsUrl, { waitUntil: "domcontentloaded" });
    const posts = await ctx.page.evaluate(() =>
      [...document.querySelectorAll("article")].flatMap((article) => {
        const link = article.querySelector<HTMLAnchorElement>("h1 a[href], h2 a[href]");
        const text = [...article.querySelectorAll("p")].map((p) => p.textContent ?? "").join(" ");
        const date = (article.textContent ?? "").match(/[a-zåäö]+ \d{1,2}, \d{4}/i)?.[0] ?? "";
        return link ? [{ title: link.textContent ?? "", date, text, url: link.href }] : [];
      }),
    );
    if (posts.length === 0) throw new Error("Hittar inga nyheter på hemsidan");
    if (posts.every((post) => !/^\d{4}-/.test(postDate(post.date)))) throw new Error("Kan inte läsa datumen på nyheterna");
    const listings = parsePosts(posts, Date.now());
    ctx.log(`${posts.length} nyheter, varav ${listings.length} verkar gälla en ledig lägenhet`);
    return listings;
  },
};
