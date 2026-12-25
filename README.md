# Hyresradar Stockholm

Privat, gratis bevakning av lediga hyresrätter i Stockholms län hos privata hyresvärdar som inte går på kötid: först till kvarn, lottning eller värdens eget val.

Sidan visar lägenheterna, när varje hyresvärd senast släppte något nytt och hur länge annonser brukar ligga ute. Allt körs på GitHub Actions och GitHub Pages, utan server.

## Kom igång

1. **Lägg in nycklarna** enligt Låst sida nedan. Utan dem sparas och publiceras ingenting.
2. **Kör en gång.** Actions, "Uppdatera och publicera", "Run workflow". Då låses även de data som redan finns.
3. **Gör repot publikt.** Settings, General, Danger Zone, "Change visibility". Det krävs för gratis GitHub Pages och fria Actions-minuter. Koden blir synlig, men innehållet på sidan är låst.
4. **Slå på GitHub Pages.** Settings, Pages, välj **GitHub Actions** under Source.
5. **Sätt väntetiden.** Settings, Environments, **vanta**, kryssa i **Wait timer**, skriv 15 och spara. Den styr de automatiska kontrollerna. Saknas `vanta`, skapa den med "New environment".
6. **Kör en gång till.** Hittar du inte knappen på mobilen, öppna `/actions/workflows/scrape.yml` i repot i webbläsaren, inloggad. Sidan hamnar på `https://<användare>.github.io/<repo>/`.

## Låst sida

Spara en hemlighet med namnet `SITE_KEYS` under Settings, Secrets and variables, Actions. Skriv en person per rad: namn, mellanslag och en egen nyckel.

```
André   <nyckel>
Gäst    <annan nyckel>
```

- Nyckeln ska ha minst 16 tecken och inga mellanslag. Bokstäver a–z och siffror fungerar bäst i länken. Låt en lösenordshanterare slumpa fram minst 20 tecken, för den låsta filen kan laddas ner och angripas i lugn och ro.
- **En gemensam länk räcker:** alla kan använda samma nyckel. Knappen "Bjud in" på sidan delar länken. Byter du nyckeln slutar länken gälla för alla som använde den.
- **Länken:** `https://<användare>.github.io/<repo>/#nyckel=<nyckel>`. Den som öppnar länken kommer in direkt och förblir inloggad på enheten. Skicka den privat, den fungerar som ett lösenord.
- **Ta bort någon:** ta bort raden och kör workflowet. Behåll minst en gammal nyckel, annars börjar historiken om. Telegram-bevakningar ligger kvar tills botens nyckel byts, eftersom boten inte vet vem som är vem.
- **Öppna för alla:** ändra `private` till `false` i `config/settings.json`.

Annonserna krypteras med AES-256 och nyckeln förstärks med PBKDF2. Upplåsningen sker i webbläsaren. Grenen `data` är låst på samma sätt.

## Ändra hur ofta sidorna kontrolleras

Öppna `config/settings.json` på GitHub, klicka på pennan och spara.

| Inställning | Betydelse |
| --- | --- |
| `dayIntervalMinutes` | Minuter mellan kontroller på dagen. Lägst 15. |
| `nightIntervalMinutes` | Minuter mellan kontroller på natten. |
| `dayStartsAtHour`, `dayEndsAtHour` | När dagen börjar och slutar, svensk tid. |
| `newForHours` | Hur länge en lägenhet räknas som ny. |
| `disabledSources` | Hyresvärdar att stänga av, till exempel `["mofab"]`. |

Räkna intervallen som ungefärliga. `timer.yml` väntar en kvart, startar en kontroll och sedan sig själv. Varje kontroll startar om timern om den har stannat. GitHubs vanliga schema finns kvar som reserv.

## Notiser

Alla kanaler är gratis och valfria. Hemligheterna läggs in under Settings, Secrets and variables, Actions, "New repository secret". Lägg aldrig in dem i koden.

### Telegram, för alla som kan låsa upp sidan

Varje person väljer själv område, hyra, yta, rum, fördelning och hyresvärd under fliken Notiser.

1. Skriv `/newbot` till [@BotFather](https://t.me/BotFather) i Telegram. Välj ett namn och ett användarnamn som slutar på `bot`.
2. Kopiera nyckeln du får och spara den som `TELEGRAM_BOT_TOKEN`.
3. Kör "Uppdatera och publicera" en gång. Knappen dyker upp på sidan av sig själv.

Boten läser meddelanden vid varje kontroll, så svaren dröjer några minuter. Prenumerationerna ligger krypterade på grenen `data` med en nyckel som härleds ur botens nyckel. Byter du nyckel börjar listan om från noll. Kommandon: `/lista`, `/bort 1`, `/stopp`.

### Mejl, för alla som kan låsa upp sidan

Var och en skriver sin e-postadress under fliken Notiser och trycker på Få mejl. Du behöver inte sköta någon lista.

1. Använd gärna ett separat Gmail-konto som avsändare. Slå på tvåstegsverifiering och skapa ett applösenord på https://myaccount.google.com/apppasswords.
2. Spara `MAIL_USER` (Gmail-adressen) och `MAIL_APP_PASSWORD` (applösenordet).
3. Formuläret dyker upp på sidan efter nästa kontroll.

Anmälan krypteras i webbläsaren och hämtas via ntfy.sh vid nästa kontroll. Adresserna ligger krypterade på grenen `data` och kan inte läsas av andra på sidan. En ny anmälan med samma adress ersätter den gamla. Varje mejl har en länk för att avsluta. Byter du applösenord behöver alla anmäla sig igen.

### Påminnelser

Var och en slår på dem under Min sida eller Kontakter. Ett mejl kommer dagen innan en sparad lägenhet stänger och när det är dags att höra av sig till en värd på kontaktlistan. Bara lägenheternas id, kontakternas namn och datum skickas, krypterat på samma sätt som mejlanmälan. Brevet, inkomsten och övriga uppgifter stannar i webbläsaren och följer inte med till en annan enhet.

Kontakterna finns i `src/shared/contacts.ts` och inkomstkraven i `src/shared/income.ts`.

### RSS och Discord

- **RSS:** `/data/feed.xml` på sidan, utan filter. Finns bara när sidan är öppen för alla.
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

Platser och delar av innerstaden finns i `src/shared/places.ts`. Namn som saknas där räknas som okänt läge och visas ändå i innerstadsfiltret.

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

- `.github/workflows/timer.yml` väcker `scrape.yml` var 15:e minut. `scripts/should-run.mjs` avgör om det är dags.
- `src/scraper/run.ts` kör en hyresvärd i taget med paus emellan. Ett fel hos en värd stoppar inte de andra, och värdens tidigare annonser ligger kvar.
- Data sparas på grenen `data`, låsta och alltid i en enda commit. `main` hålls ren.
- Slutar en värd fungera visas det på sidan. Loggen under Actions visar vad skraparen såg.

## Vad som inte bevakas

- **HomeQ, och därmed Slättö med flera:** HomeQ:s användarvillkor förbjuder automatisk hämtning. Sidan länkar dit i stället.
- **Wåhlins, Victoriahems, Stenas och Rikshems köannonser:** filtreras bort, eftersom de kräver kötid.
- **Värdar med egen kö eller Bostadsförmedlingen:** till exempel Wallenstam, Balder, ByggVesta, Einar Mattsson och Olov Lindgren.
