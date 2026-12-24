# Hyresradar Stockholm

Gratis bevakning av lediga hyresrätter i Stockholms län hos privata hyresvärdar som inte går på kötid: först till kvarn, lottning eller värdens eget val.

Sidan visar lägenheterna, när varje hyresvärd senast släppte något nytt och hur länge annonser brukar ligga ute. Allt körs på GitHub Actions och GitHub Pages, utan server.

## Kom igång

1. **Gör repot publikt.** Settings, General, längst ner under Danger Zone, "Change visibility". Publika repon har fria Actions-minuter och kan använda GitHub Pages gratis. Schemat vilar så länge repot är privat.
2. **Slå på GitHub Pages.** Settings, Pages, välj **GitHub Actions** under Source.
3. **Starta första publiceringen.** Actions, "Uppdatera och publicera", "Run workflow".

Sidan hamnar på `https://<användare>.github.io/<repo>/`. Därefter sköter den sig själv.

## Ändra hur ofta sidorna kontrolleras

Öppna `config/settings.json` på GitHub, klicka på pennan och spara.

| Inställning | Betydelse |
| --- | --- |
| `dayIntervalMinutes` | Minuter mellan kontroller på dagen. Lägst 15. |
| `nightIntervalMinutes` | Minuter mellan kontroller på natten. |
| `dayStartsAtHour`, `dayEndsAtHour` | När dagen börjar och slutar, svensk tid. |
| `newForHours` | Hur länge en lägenhet räknas som ny. |
| `disabledSources` | Hyresvärdar att stänga av, till exempel `["mofab"]`. |

GitHub startar ibland schemalagda körningar flera minuter för sent, så räkna intervallen som ungefärliga.

## Notiser

- **RSS:** `/data/feed.xml` på sidan. Fungerar i alla RSS-läsare.
- **Discord (valfritt):** skapa en webhook i en kanal. Lägg in adressen under Settings, Secrets and variables, Actions, "New repository secret", med namnet `DISCORD_WEBHOOK_URL`. Bara helt nya lägenheter skickas.

## Köra lokalt

Kräver Node 22 eller senare.

```bash
npm install
npx playwright install chromium
npm run scrape            # alla hyresvärdar
npm run scrape -- wahlin  # bara en
npm run dev               # webbplatsen
npm test
```

## Lägga till en hyresvärd

1. Kontrollera att värden inte går på kötid, och att villkor och `robots.txt` tillåter automatisk hämtning.
2. Lägg till värden i `LANDLORDS` i `src/shared/landlords.ts`.
3. Skapa `src/adapters/<id>.ts` med en `LandlordAdapter` och registrera den i `src/adapters/index.ts`. Använder värden adresser som `/ledigt/lagenhet` kan du utgå från `hasselbyhem.ts` eller `wahlin.ts`.
4. Kasta ett fel om sidan inte känns igen. Returnera `[]` bara när listan säkert är tom.

## Så hänger det ihop

- `.github/workflows/scrape.yml` väcks var 15:e minut. `scripts/should-run.mjs` avgör om det är dags.
- `src/scraper/run.ts` kör en hyresvärd i taget med paus emellan. Ett fel hos en värd stoppar inte de andra, och värdens tidigare annonser ligger kvar.
- Data sparas på grenen `data`, som alltid har en enda commit. `main` hålls ren.
- Slutar en värd fungera visas det på sidan. `diagnostics.json` på grenen `data` visar vad skraparen såg.

## Vad som inte bevakas

- **HomeQ, och därmed Slättö med flera:** HomeQ:s användarvillkor förbjuder automatisk hämtning. Sidan länkar dit i stället.
- **Wåhlins, Victoriahems, Stenas och Rikshems köannonser:** filtreras bort, eftersom de kräver kötid.
- **Värdar med egen kö eller Bostadsförmedlingen:** till exempel Wallenstam, Balder, ByggVesta, Einar Mattsson och Olov Lindgren.
