import { useState } from "react";
import type { ListingsFile } from "../shared/types.ts";
import { INNER_CITY, INNER_PARTS } from "../shared/places.ts";
import { activeCount, DEFAULT_FILTERS, type Filters, pickPlaces, type Sort } from "./filters.ts";
import { CriteriaFields } from "./CriteriaFields.tsx";

const SORTS: [Sort, string][] = [
  ["nyast", "Nyast först"],
  ["hyra", "Lägst hyra"],
  ["kvmpris", "Lägst hyra per m²"],
  ["rum", "Flest rum"],
  ["yta", "Störst yta"],
];

interface Props {
  data: ListingsFile;
  filters: Filters;
  onChange: (filters: Filters) => void;
  shown: number;
}

export function FilterPanel({ data, filters, onChange, shown }: Props) {
  const [open, setOpen] = useState(false);
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  const active = activeCount(filters);
  const places = filters.municipalities;
  const inner = places.includes(INNER_CITY);
  const togglePlace = (place: string) =>
    set({ municipalities: places.includes(place) ? places.filter((x) => x !== place) : pickPlaces(places, [...places, place]) });

  return (
    <form className="filters" role="search" onSubmit={(event) => event.preventDefault()}>
      <div className="filter-bar">
        <input
          type="search"
          aria-label="Sök adress eller område. Skilj flera åt med komma"
          placeholder="Område, t.ex. Hornstull, Farsta"
          value={filters.text}
          onChange={(e) => set({ text: e.target.value })}
        />
        <button type="button" className="quiet filter-toggle" aria-expanded={open} aria-controls="fler-filter" onClick={() => setOpen(!open)}>
          Filter{active > 0 ? ` (${active})` : ""}
        </button>
      </div>

      <div className="quick" role="group" aria-label="Snabbval för innerstan">
        <button type="button" aria-pressed={inner} onClick={() => togglePlace(INNER_CITY)}>Hela innerstan</button>
        {INNER_PARTS.map((part) => (
          <button key={part} type="button" aria-pressed={places.includes(part)} onClick={() => togglePlace(part)}>{part}</button>
        ))}
      </div>

      <div id="fler-filter" className={open ? "filter-more open" : "filter-more"}>
        <CriteriaFields filters={filters} set={set} disabledSources={data.settings.disabledSources} />
        <div className="toggles">
          <label className="check">
            <input type="checkbox" checked={filters.onlyNew} onChange={(e) => set({ onlyNew: e.target.checked })} />
            Endast nya ({data.settings.newForHours} tim)
          </label>
          <label className="check">
            <input type="checkbox" checked={filters.onlySaved} onChange={(e) => set({ onlySaved: e.target.checked })} />
            Endast sparade
          </label>
          <label className="check">
            <input type="checkbox" checked={filters.hideApplied} onChange={(e) => set({ hideApplied: e.target.checked })} />
            Dölj sökta
          </label>
        </div>
      </div>

      <a className="watch" href="#notiser">Få notis när något nytt matchar</a>

      <div className="result-bar">
        <span role="status">{shown === data.listings.length ? `Visar alla ${shown}` : `Visar ${shown} av ${data.listings.length}`}</span>
        {(active > 0 || filters.text) && (
          <button type="button" className="link" onClick={() => onChange({ ...DEFAULT_FILTERS, sort: filters.sort })}>Rensa filter</button>
        )}
        <select aria-label="Sortering" value={filters.sort} onChange={(e) => set({ sort: e.target.value as Sort })}>
          {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
    </form>
  );
}
