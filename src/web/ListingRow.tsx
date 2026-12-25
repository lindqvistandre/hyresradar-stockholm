import { checkIncome, type Finances } from "../shared/income.ts";
import type { Listing } from "../shared/types.ts";
import { ago, ALLOCATION_LABEL, dayMonth, dayTime, moveIn, number, rooms } from "./format.ts";

interface Props {
  listing: Listing;
  now: number;
  saved?: boolean;
  onSave?: (id: string) => void;
  /** Dagen man sökte, om man har gjort det. */
  appliedAt?: string;
  onApply?: (listing: Listing) => void;
  finances?: Finances;
}

export function ListingRow({ listing: l, now, saved = false, onSave, appliedAt, onApply, finances }: Props) {
  const place = l.municipality && l.municipality !== l.area ? `${l.area}, ${l.municipality}` : l.area;
  const map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${l.title}, ${l.area}, ${l.municipality ?? ""}`)}`;
  const income = finances && !l.removedAt ? checkIncome(l, finances) : null;
  return (
    <li className="listing">
      <div className="where">
        <h3>{l.title}</h3>
        <p>{place}</p>
        <p className="muted">{l.sourceName}</p>
      </div>

      <dl className="facts">
        <div className="rent"><dt>Hyra</dt><dd>{l.rent ? `${number(l.rent)} kr` : "Se annonsen"}</dd></div>
        <div><dt>Rum</dt><dd>{l.rooms ? rooms(l.rooms) : "–"}</dd></div>
        <div><dt>Yta</dt><dd>{l.sqm ? `${number(l.sqm)} m²` : "–"}</dd></div>
      </dl>

      <div className="state">
        {appliedAt && <span className="badge applied-badge">Sökt {dayMonth(appliedAt)}</span>}
        {l.isNew && <span className="badge new">Ny</span>}
        <span className={`badge ${l.allocationType}`}>{ALLOCATION_LABEL[l.allocationType]}</span>
        {l.features.map((feature) => <span key={feature} className="feature">{feature}</span>)}
      </div>

      <ul className="when muted">
        {l.removedAt ? (
          <li>Försvann {dayMonth(l.removedAt)}</li>
        ) : l.baseline ? (
          <li title="Annonsen fanns redan när bevakningen av hyresvärden började">Fanns redan {dayMonth(l.firstSeenAt)}</li>
        ) : (
          <li title={dayTime(l.firstSeenAt)}>Upptäckt {ago(l.firstSeenAt, now)}</li>
        )}
        {l.applyBy && !l.removedAt && <li className="deadline">Anmäl senast {moveIn(l.applyBy)}</li>}
        {l.availableFrom && <li>Inflyttning {moveIn(l.availableFrom)}</li>}
      </ul>

      {income && (
        <p className={income.ok ? "income-ok" : "note"}>
          {income.ok ? "Inkomsten räcker enligt värdens krav." : `Värden kräver minst ${number(income.needed)} kr i månaden ${income.kind}.`}
        </p>
      )}
      {l.note && !l.removedAt && <p className="note">{l.note}</p>}

      {!l.removedAt && (
        <div className="actions">
          <a className="primary" href={l.url} target="_blank" rel="noopener noreferrer">Öppna annonsen<span className="sr"> för {l.title}</span></a>
          <a className="quiet" href={map} target="_blank" rel="noopener noreferrer">Karta</a>
          {onSave && <button type="button" className="quiet" aria-pressed={saved} onClick={() => onSave(l.id)}>{saved ? "Sparad" : "Spara"}</button>}
          {onApply && <button type="button" className="quiet" aria-pressed={Boolean(appliedAt)} onClick={() => onApply(l)}>{appliedAt ? "Ångra sökt" : "Markera som sökt"}</button>}
        </div>
      )}
    </li>
  );
}
