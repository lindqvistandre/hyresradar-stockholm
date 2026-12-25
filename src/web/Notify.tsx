import { describe, encode, MAX_CODE } from "../shared/criteria.ts";
import type { ListingsFile } from "../shared/types.ts";
import { CriteriaFields } from "./CriteriaFields.tsx";
import { MailSignup } from "./MailSignup.tsx";
import { applyFilters, DEFAULT_FILTERS, type Filters, toCriteria } from "./filters.ts";

interface Props {
  data: ListingsFile;
  filters: Filters;
  onChange: (filters: Filters) => void;
}

export function Notify({ data, filters, onChange }: Props) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  const criteria = toCriteria(filters);
  const code = encode(criteria);
  const access = data.telegramAccess ?? "";
  const tooLong = access.length + code.length > MAX_CODE;
  const matching = applyFilters(data.listings, { ...filters, onlyNew: false, onlySaved: false, hideApplied: false }, new Set()).length;
  const { dayIntervalMinutes: day, nightIntervalMinutes: night } = data.settings;

  return (
    <section className="notify">
      <h2>Få notis om nya lägenheter</h2>
      <p className="intro">Välj vad du söker. Du får ett meddelande när en ny lägenhet utan kötid matchar.</p>

      <form onSubmit={(event) => event.preventDefault()}>
        <label className="field">
          Område eller gata
          <input type="text" placeholder="Hornstull, Farsta, Nacka" value={filters.text} onChange={(e) => set({ text: e.target.value })} />
          <span className="muted">Skilj flera åt med komma.</span>
        </label>
        <CriteriaFields filters={filters} set={set} disabledSources={data.settings.disabledSources} />
      </form>

      <div className="summary" role="status">
        <p><strong>Du bevakar:</strong> {describe(criteria)}</p>
        <p className="muted">{matching} av {data.listings.length} lägenheter matchar just nu.</p>
        {matching === 0 && criteria.text && criteria.municipalities.length > 0 && (
          <p>Både sökordet och den valda platsen måste stämma. Vill du bevaka både Farsta och Nacka, skriv "Farsta, Nacka" som område och välj ingen plats i listorna.</p>
        )}
        <button type="button" className="link" onClick={() => onChange({ ...DEFAULT_FILTERS, sort: filters.sort })}>Rensa val</button>
      </div>

      {tooLong ? (
        <p className="error-text">Valen får inte plats i en bevakning. Korta sökordet eller välj färre hyresvärdar. </p>
      ) : (
        <ul className="channels">
          <li>
            <h3>Mejl</h3>
            {data.mailRelay ? (
              <>
                <p>Skriv din adress, så får du ett mejl när något nytt matchar valen ovan. Anmäl dig igen om du vill ändra valen.</p>
                <MailSignup secret={data.mailRelay} code={code} wait={night} />
                <p className="muted">Adressen sparas krypterat och syns inte för andra. Varje mejl har en länk för att avsluta.</p>
              </>
            ) : (
              <p>Mejlnotiser är inte påslagna än.</p>
            )}
          </li>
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
        </ul>
      )}
      <p className="muted note-text">
        Hyresvärdarna kontrolleras ungefär var {day}:e minut på dagen och var {night}:e på natten. Skaffa konto hos hyresvärdarna i förväg, så hinner du söka direkt när notisen kommer.
      </p>
    </section>
  );
}
