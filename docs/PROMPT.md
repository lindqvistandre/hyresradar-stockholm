# Prompten bakom projektet

Den ursprungliga prompten var tydlig om struktur och leverans. När hyresvärdarnas sajter kontrollerades den 24 december 2026 visade det sig att flera antaganden inte höll.

## Det som ändrades

| Ursprunglig prompt | Verkligheten | Lösning |
| --- | --- | --- |
| Alla annonser hos en listad värd är köfria | Wåhlin, Victoriahem, Stena och Rikshem blandar köfria annonser med sådana som går via extern kö | Varje annons kontrolleras, inte bara värden |
| Hämta Slättö | Annonserna ligger på HomeQ, vars villkor förbjuder automatisk hämtning | Länk under "Kolla själv" |
| Stena saknas | Har en öppen lista med lägenheter märkta först till kvarn | Tillagd |
| Fel hos en värd ger tom lista | Då ser alla annonser ut att vara borttagna och sedan nya igen | Tidigare annonser ligger kvar tills en lyckad kontroll |
| Allt i första körningen är nytt | Annonserna kan ha legat ute i veckor | Första körningen är en utgångspunkt och märks så |
| Fast schema var 30:e minut | Olika behov dag och natt | Styrs i `config/settings.json` |
| Data på `main` | Omkring 40 commits om dagen | Egen gren med en enda commit |

## Prompten

> Bygg en gratis, öppen webbplats som visar lediga förstahandskontrakt i Stockholms län hos privata hyresvärdar där kötid inte avgör.
>
> **För vem:** den som söker bostad utan kötid, oftast på mobilen, och behöver hinna först.
>
> **Sidan ska svara på:** Vad kan jag söka nu? Vad är nytt? Hur fördelas lägenheten? När släppte varje hyresvärd något senast, och hur ofta händer det?
>
> **Regler för data**
> 1. Kontrollera varje hyresvärds sajt, villkor och `robots.txt` innan du skriver en adapter. Hämta inte där det är förbjudet, länka i stället.
> 2. Avgör per annons om den är köfri. Säger källorna emot varandra, skriv ut det vid annonsen.
> 3. Ett fel är inte samma sak som noll lägenheter. En adapter som inte känner igen sidan ska kasta ett fel.
> 4. Påstå aldrig mer än du vet. Tider räknas från när annonsen först syntes, och annonser från första körningen märks som äldre.
> 5. Presentera dig ärligt i user-agent, hämta en värd i taget och läs varje detaljsida högst en gång.
>
> **Teknik:** TypeScript, Playwright, React och Vite på GitHub Actions och GitHub Pages. Inga löpande kostnader. En adapter per hyresvärd bakom ett gemensamt gränssnitt. Kontrollintervallet ändras i en fil.
>
> **Klart när:** en körning mot de riktiga sajterna har gett rimlig data för varje värd, stickprov stämmer mot hyresvärdens sida, och sidan fungerar på en 375 pixlar bred skärm.
