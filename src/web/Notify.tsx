import { useState } from "react";
import { describe, encode, MAX_CODE } from "../shared/criteria.ts";
import type { ListingsFile } from "../shared/types.ts";
import { CriteriaFields } from "./CriteriaFields.tsx";
import { applyFilters, DEFAULT_FILTERS, type Filters, toCriteria } from "./filters.ts";

interface Props {
  data: ListingsFile;
  filters: Filters;
  onChange: (filters: Filters) => void;
}

export function Notify({ data, filters, onChange }: Props) {
  const [copied, setCopied] = useState(false);
  const set = (patch: Partial<Filters>) => {
    setCopied(false);
    onChange({ ...filters, ...patch });
  };
  const criteria = toCriteria(filters);
  const code = encode(criteria);
  const access = data.telegramAccess ?? "";
  const tooLong = access.length + code.length > MAX_CODE;
  const matching = applyFilters(data.listings, { ...filters, onlyNew: false, onlySaved: false }, new Set()).length;
  const { dayIntervalMinutes: day, nightIntervalMinutes: night } = data.settings;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // Koden står i klartext bredvid och går att markera.
    }
  };

  return (
    <section className="notify">
      <h2>Få notis om nya lägenheter</h2>
      <p className="intro">Välj vad du söker. Du får ett meddelande när en ny lägenhet utan kötid matchar.</p>

      <form onSubmit={(event) => event.preventDefault()}>
        <label className="field">
          Område eller gata
          <input type="text" placeholder="Farsta, Hökarängen, Nacka" value={filters.text} onChange={(e) => set({ text: e.target.value })} />
          <span className="muted">Skilj flera åt med komma.</span>
        </label>
        <CriteriaFields filters={filters} set={set} disabledSources={data.settings.disabledSources} />
      </form>

      <div className="summary" role="status">
        <p><strong>Du bevakar:</strong> {describe(criteria)}</p>
        <p className="muted">{matching} av {data.listings.length} lägenheter matchar just nu.</p>
        {matching === 0 && criteria.text && criteria.municipalities.length > 0 && (
          <p>Både området och kommunen måste stämma. Vill du bevaka Farsta och hela Nacka, skapa två bevakningar.</p>
        )}
        <button type="button" className="link" onClick={() => { setCopied(false); onChange({ ...DEFAULT_FILTERS, sort: filters.sort }); }}>Rensa val</button>
      </div>

      {tooLong ? (
        <p className="error-text">Valen får inte plats i en bevakning. Korta sökordet eller välj färre hyresvärdar. Du kan ha upp till fem bevakningar.</p>
      ) : (
        <ul className="channels">
          <li>
            <h3>Telegram</h3>
            {data.telegramBot ? (
              <>
                <p>Gratis och snabbast. Tryck på knappen och sedan på Starta i Telegram. Bekräftelsen kommer vid nästa kontroll, oftast inom {day} minuter.</p>
                <a className="primary" href={`https://t.me/${data.telegramBot}?start=${access}${code}`} target="_blank" rel="noopener noreferrer">Bevaka i Telegram</a>
                <p className="muted">Bara ditt chattnummer och dina val sparas, krypterat. Skriv /stopp till boten så raderas de.</p>
              </>
            ) : (
              <p>Telegram-notiser är inte påslagna än.</p>
            )}
          </li>
          {!__LOCKED__ && <li>
            <h3>RSS</h3>
            <p>Alla nya lägenheter i din RSS-läsare, utan filter och utan att något sparas om dig.</p>
            <a className="quiet" href="./data/feed.xml">Öppna RSS-flödet</a>
          </li>}
          <li>
            <h3>Mejl</h3>
            <p>Mejllistan sköts för hand av den som driver sidan. Skicka med din kod om du vill stå på den.</p>
            <p><code>{code}</code></p>
            <button type="button" className="quiet" onClick={copy}>{copied ? "Koden är kopierad" : "Kopiera koden"}</button>
          </li>
        </ul>
      )}
      <p className="muted note-text">
        Hyresvärdarna kontrolleras ungefär var {day}:e minut på dagen och var {night}:e på natten. Skaffa konto hos hyresvärdarna i förväg, så hinner du söka direkt när notisen kommer.
      </p>
    </section>
  );
}
