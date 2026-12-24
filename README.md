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

Alla kanaler är gratis och valfria. Hemligheterna läggs in under Settings, Secrets and variables, Actions, "New repository secret". Lägg aldrig in dem i koden.

### Telegram, för alla som besöker sidan

Varje besökare väljer själv område, hyra, yta, rum, fördelning och hyresvärd under fliken Notiser.

1. Skriv `/newbot` till [@BotFather](https://t.me/BotFather) i Telegram. Välj ett namn och ett användarnamn som slutar på `bot`.
2. Kopiera nyckeln du får och spara den som `TELEGRAM_BOT_TOKEN`.
3. Kör "Uppdatera och publicera" en gång. Knappen dyker upp på sidan av sig själv.

Boten läser meddelanden vid varje kontroll, så svaren dröjer några minuter. Prenumerationerna ligger krypterade på grenen `data` med en nyckel som härleds ur botens nyckel. Byter du nyckel börjar listan om från noll. Kommandon: `/lista`, `/bort 1`, `/stopp`.

### Mejl, för dig och dem du lägger till

1. Använd gärna ett separat Gmail-konto. Slå på tvåstegsverifiering och skapa ett applösenord på https://myaccount.google.com/apppasswords.
2. Spara `MAIL_USER` (Gmail-adressen) och `MAIL_APP_PASSWORD` (applösenordet).
3. Spara `MAIL_SUBSCRIBERS` med en mottagare per rad: adress, mellanslag och koden från fliken Notiser. Utan kod skickas allt. Saknas `MAIL_SUBSCRIBERS` går alla mejl till `MAIL_USER`.

Lägg bara till personer som själva har bett om det.

### RSS och Discord

- **RSS:** `/data/feed.xml` på sidan, utan filter.
- **Discord:** spara adressen till en webhook som `DISCORD_WEBHOOK_URL`.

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

Kontrollera först att värden inte går på kötid, och att villkor och `robots.txt` tillåter automatisk hämtning. Besökare kan föreslå värdar via länken på fliken Hyresvärdar, och förslagen hamnar under Issues.

### Utan kod

Många hyresvärdar har samma portal. Ligger listan på en adress som slutar på `/ledigt/lagenhet` räcker det med en rad i `config/extra-landlords.json`:

```json
[
  {
    "id": "exempelvarden",
    "code": "ex",
    "name": "Exempelvärden",
    "allocationType": "värdens-val",
    "listingsUrl": "https://minasidor.exempel.se/ledigt/lagenhet",
    "rulesUrl": "https://www.exempel.se/uthyrningspolicy",
    "howItWorks": "Så här väljer de hyresgäst.",
    "defaultMunicipality": "Stockholm",
    "onlyWithText": "Bolotto"
  }
]
```

- `code` är två tecken, unikt, och får aldrig ändras eftersom det ingår i sparade bevakningar.
- `allocationType` är `först-till-kvarn`, `lottning`, `värdens-val` eller `okänd`.
- `defaultMunicipality` och `onlyWithText` är valfria.

Annonser som söks via extern kö sorteras bort automatiskt.

### Med kod, för andra sajter

1. Lägg till värden i `LANDLORDS` i `src/shared/landlords.ts`.
2. Skapa `src/adapters/<id>.ts` med en `LandlordAdapter` och registrera den i `src/adapters/index.ts`.
3. Kasta ett fel om sidan inte känns igen. Returnera `[]` bara när listan säkert är tom.

## Så hänger det ihop

- `.github/workflows/scrape.yml` väcks var 15:e minut. `scripts/should-run.mjs` avgör om det är dags.
- `src/scraper/run.ts` kör en hyresvärd i taget med paus emellan. Ett fel hos en värd stoppar inte de andra, och värdens tidigare annonser ligger kvar.
- Data sparas på grenen `data`, som alltid har en enda commit. `main` hålls ren.
- Slutar en värd fungera visas det på sidan. `diagnostics.json` på grenen `data` visar vad skraparen såg.

## Vad som inte bevakas

- **HomeQ, och därmed Slättö med flera:** HomeQ:s användarvillkor förbjuder automatisk hämtning. Sidan länkar dit i stället.
- **Wåhlins, Victoriahems, Stenas och Rikshems köannonser:** filtreras bort, eftersom de kräver kötid.
- **Värdar med egen kö eller Bostadsförmedlingen:** till exempel Wallenstam, Balder, ByggVesta, Einar Mattsson och Olov Lindgren.
