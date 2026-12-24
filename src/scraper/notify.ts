import { readFile } from "node:fs/promises";
import type { Listing } from "../shared/types.ts";
import { ALLOCATION_TEXT, summary } from "./feed.ts";

const COLORS = { "först-till-kvarn": 0xe5674a, lottning: 0x5b9bd5, "värdens-val": 0x8fb573, okänd: 0x8a9a94 } as const;

const webhook = process.env.DISCORD_WEBHOOK_URL;
const listings = JSON.parse(await readFile(".tmp/new.json", "utf8").catch(() => "[]")) as Listing[];

if (!webhook) {
  console.log("DISCORD_WEBHOOK_URL saknas, hoppar över notiser.");
} else {
  // Discord tillåter tio kort per meddelande.
  for (let i = 0; i < listings.length; i += 10) {
    const batch = listings.slice(i, i + 10);
    const response = await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        content: i === 0 ? `**${listings.length} ${listings.length === 1 ? "ny lägenhet" : "nya lägenheter"} utan kötid**` : undefined,
        allowed_mentions: { parse: [] },
        embeds: batch.map((listing) => ({
          title: `${listing.title}, ${listing.area}`.slice(0, 250),
          url: listing.url,
          description: summary(listing),
          color: COLORS[listing.allocationType],
          fields: [
            { name: "Fördelning", value: ALLOCATION_TEXT[listing.allocationType], inline: true },
            { name: "Inflyttning", value: listing.availableFrom ?? "Se annonsen", inline: true },
            ...(listing.applyBy ? [{ name: "Anmäl senast", value: listing.applyBy, inline: true }] : []),
          ],
          footer: { text: listing.sourceName },
          timestamp: listing.firstSeenAt,
        })),
      }),
    });
    // Skriv aldrig ut adressen, den är hemlig.
    if (!response.ok) throw new Error(`Discord svarade ${response.status}`);
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  console.log(`Skickade ${listings.length} notiser.`);
}
