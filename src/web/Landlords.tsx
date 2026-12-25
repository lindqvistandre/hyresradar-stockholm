import { ALL_LANDLORDS, MANUAL_LANDLORDS } from "../shared/landlords.ts";
import type { ListingsFile, SourceState, SourceStatus } from "../shared/types.ts";
import { ago, ALLOCATION_LABEL, dayMonth, dayTime, number } from "./format.ts";

const STATE_TEXT: Record<SourceState, string> = {
  ok: "Fungerar",
  warning: "Fungerar delvis",
  error: "Kunde inte läsas",
  disabled: "Avstängd",
};

interface BoardProps {
  sources: SourceStatus[];
  now: number;
  onSelect: (id: string) => void;
}

/** Trapphusets namntavla: en rad per hyresvärd, med senaste släppet till höger. */
export function NameBoard({ sources, now, onSelect }: BoardProps) {
  return (
    <section className="board">
      <div className="board-head"><h2>Senast nytt hos</h2><span>Lediga nu</span></div>
      <ul>
        {sources.map((source) => (
          <li key={source.id}>
            <button type="button" onClick={() => onSelect(source.id)}>
              <span className={`dot ${source.status}`} title={source.error ?? STATE_TEXT[source.status]} />
              <span className="name">{source.name}</span>
              <span className="last">{source.lastNewListing ? ago(source.lastNewListing.at, now).replace("för ", "").replace(" sedan", "") : "inget än"}</span>
              <span className="count">{source.count}<span className="sr"> lediga</span></span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SourceDetails({ data, now, onSelect }: { data: ListingsFile; now: number; onSelect: (id: string) => void }) {
  return (
    <section>
      <h2>Hyresvärdarna som bevakas</h2>
      <p className="intro">
        Bevakningen började {dayMonth(data.trackingSince)}. Hyresvärdarna visar inte alltid när en annons lades ut, så tiderna räknas från när den först syntes här.
      </p>
      <ul className="sources">
        {data.sources.map((source) => {
          const landlord = ALL_LANDLORDS.find((l) => l.id === source.id);
          if (!landlord) return null;
          return (
            <li key={source.id}>
              <div className="source-head">
                <h3>{source.name}</h3>
                <span className="state-text"><span className={`dot ${source.status}`} aria-hidden="true" />{STATE_TEXT[source.status]}</span>
              </div>
              <span className={`badge ${landlord.allocationType}`}>{ALLOCATION_LABEL[landlord.allocationType]}</span>
              <p>{landlord.howItWorks}</p>
              {source.error && (
                <p className="error-text">
                  {source.error}
                  {source.status === "error" && source.lastSuccessAt && ` Senast läst ${ago(source.lastSuccessAt, now)}, annonserna nedan kan vara inaktuella.`}
                </p>
              )}
              <dl className="stats">
                <div>
                  <dt>Senaste nya lägenhet</dt>
                  <dd>
                    {source.lastNewListing ? (
                      <>{source.lastNewListing.title}, {source.lastNewListing.area} <span className="muted">({dayTime(source.lastNewListing.at)})</span></>
                    ) : source.trackedSince ? (
                      `Ingen ny sedan ${dayMonth(source.trackedSince)}`
                    ) : (
                      "Har inte kunnat läsas än"
                    )}
                  </dd>
                </div>
                <div><dt>Lediga nu</dt><dd>{source.count}</dd></div>
                <div><dt>Nya senaste 7 dagarna</dt><dd>{source.newLast7Days}</dd></div>
                <div><dt>Nya senaste 30 dagarna</dt><dd>{source.newLast30Days}</dd></div>
                <div><dt>Ligger oftast ute</dt><dd>{source.medianDaysOnline === null ? "För lite data än" : source.medianDaysOnline < 1 ? "Under ett dygn" : `${number(source.medianDaysOnline)} dagar`}</dd></div>
                <div><dt>Senast kontrollerad</dt><dd>{source.lastCheckedAt ? ago(source.lastCheckedAt, now) : "Aldrig"}</dd></div>
              </dl>
              <div className="actions">
                {source.count > 0 && <button type="button" className="primary" onClick={() => onSelect(source.id)}>Visa {source.count} {source.count === 1 ? "lägenhet" : "lägenheter"}</button>}
                <a className="quiet" href={landlord.listingsUrl} target="_blank" rel="noopener noreferrer">Hyresvärdens lista</a>
                <a className="quiet" href={landlord.rulesUrl} target="_blank" rel="noopener noreferrer">Krav och regler</a>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function ManualList() {
  return (
    <section className="manual">
      <h2>Fler vägar utan kötid</h2>
      <p className="intro">De här går inte att bevaka automatiskt, eller ligger utanför bevakningen av privata hyresvärdar. Titta in själv då och då. Små värdar att mejla eller ringa finns under <a href="#kontakter">Kontakter</a>.</p>
      <ul className="sources">
        {MANUAL_LANDLORDS.map((landlord) => (
          <li key={landlord.name}>
            <div className="source-head">
              <h3>{landlord.name}</h3>
              <span className="muted">{landlord.owner === "privat" ? "Privat" : "Kommunal"}</span>
            </div>
            <p>{landlord.how}</p>
            <p className="muted">{landlord.why}</p>
            <div className="actions"><a className="quiet" href={landlord.url} target="_blank" rel="noopener noreferrer">Gå till sidan</a></div>
          </li>
        ))}
      </ul>
      <p className="suggest">
        Saknas en hyresvärd?{" "}
        <a href={`https://github.com/${__REPO__}/issues/new?template=ny-hyresvard.yml`} target="_blank" rel="noopener noreferrer">Föreslå en ny</a>
      </p>
    </section>
  );
}
