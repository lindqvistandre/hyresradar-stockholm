import { useState } from "react";
import type { AllocationType, ListingsFile } from "../shared/types.ts";
import { activeCount, DEFAULT_FILTERS, type Filters, type Sort } from "./filters.ts";
import { ALLOCATION_LABEL } from "./format.ts";

const ALLOCATIONS: AllocationType[] = ["först-till-kvarn", "lottning", "värdens-val"];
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
  const municipalities = [...new Set(data.listings.flatMap((l) => l.municipality ?? []))].sort((a, b) => a.localeCompare(b, "sv"));
  const active = activeCount(filters);

  return (
    <form className="filters" role="search" onSubmit={(event) => event.preventDefault()}>
      <div className="filter-bar">
        <input
          type="search"
          aria-label="Sök adress, område eller hyresvärd"
          placeholder="Sök adress eller område"
          value={filters.text}
          onChange={(e) => set({ text: e.target.value })}
        />
        <button type="button" className="quiet filter-toggle" aria-expanded={open} aria-controls="fler-filter" onClick={() => setOpen(!open)}>
          Filter{active > 0 ? ` (${active})` : ""}
        </button>
      </div>

      <div id="fler-filter" className={open ? "filter-more open" : "filter-more"}>
        <fieldset>
          <legend>Så fördelas lägenheten</legend>
          {ALLOCATIONS.map((type) => (
            <label key={type} className="check">
              <input
                type="checkbox"
                checked={filters.allocation.includes(type)}
                onChange={(e) => set({ allocation: e.target.checked ? [...filters.allocation, type] : filters.allocation.filter((x) => x !== type) })}
              />
              {ALLOCATION_LABEL[type]}
            </label>
          ))}
        </fieldset>
        <div className="fields">
          <label>
            Högsta hyra
            <input type="number" inputMode="numeric" min="0" step="500" placeholder="Ingen gräns" value={filters.maxRent} onChange={(e) => set({ maxRent: e.target.value })} />
          </label>
          <label>
            Minst antal rum
            <select value={filters.minRooms} onChange={(e) => set({ minRooms: e.target.value })}>
              <option value="">Alla</option>
              {["2", "3", "4", "5"].map((n) => <option key={n} value={n}>{n} rum</option>)}
            </select>
          </label>
          <label>
            Kommun
            <select value={filters.municipality} onChange={(e) => set({ municipality: e.target.value })}>
              <option value="">Alla</option>
              {municipalities.map((name) => <option key={name}>{name}</option>)}
            </select>
          </label>
          <label>
            Hyresvärd
            <select value={filters.source} onChange={(e) => set({ source: e.target.value })}>
              <option value="">Alla</option>
              {data.sources.filter((s) => s.status !== "disabled").map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        </div>
        <div className="toggles">
          <label className="check">
            <input type="checkbox" checked={filters.onlyNew} onChange={(e) => set({ onlyNew: e.target.checked })} />
            Endast nya ({data.settings.newForHours} tim)
          </label>
          <label className="check">
            <input type="checkbox" checked={filters.onlySaved} onChange={(e) => set({ onlySaved: e.target.checked })} />
            Endast sparade
          </label>
        </div>
      </div>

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
