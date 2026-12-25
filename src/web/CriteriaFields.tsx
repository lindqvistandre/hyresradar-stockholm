import { ALLOCATIONS } from "../shared/criteria.ts";
import { ALL_LANDLORDS } from "../shared/landlords.ts";
import { INNER_CITY, INNER_PARTS } from "../shared/places.ts";
import { MUNICIPALITIES } from "../shared/municipalities.ts";
import { type Filters, pickPlaces } from "./filters.ts";
import { ALLOCATION_LABEL } from "./format.ts";

interface ChoiceProps<T extends string> {
  label: string;
  options: readonly (readonly [T, string])[];
  chosen: T[];
  onChange: (chosen: T[]) => void;
  /** Visas när inget är valt. */
  none?: string;
}

/** Hopfälld lista där man kan kryssa i flera. */
function Choice<T extends string>({ label, options, chosen, onChange, none = "Alla" }: ChoiceProps<T>) {
  const names = options.filter(([id]) => chosen.includes(id)).map(([, name]) => name);
  return (
    <details className="choice">
      <summary>
        <span className="muted">{label}</span>
        <span className="chosen">{names.length === 0 ? none : names.length < 3 ? names.join(", ") : `${names.length} valda`}</span>
      </summary>
      <div className="options">
        {options.map(([id, name]) => (
          <label key={id} className="check">
            <input type="checkbox" checked={chosen.includes(id)} onChange={(e) => onChange(e.target.checked ? [...chosen, id] : chosen.filter((x) => x !== id))} />
            {name}
          </label>
        ))}
      </div>
    </details>
  );
}

/** Kraven på lägenheten. Samma fält används för listan och för notiser. */
export function CriteriaFields({ filters, set, disabledSources }: { filters: Filters; set: (patch: Partial<Filters>) => void; disabledSources: string[] }) {
  return (
    <>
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
          Minsta yta, m²
          <input type="number" inputMode="numeric" min="0" step="5" placeholder="Ingen gräns" value={filters.minSqm} onChange={(e) => set({ minSqm: e.target.value })} />
        </label>
        <label>
          Minst antal rum
          <select value={filters.minRooms} onChange={(e) => set({ minRooms: e.target.value })}>
            <option value="">Alla</option>
            {["2", "3", "4", "5"].map((n) => <option key={n} value={n}>{n} rum</option>)}
          </select>
        </label>
      </div>
      <div className="choices">
        <Choice
          label="Innerstan"
          none={filters.municipalities.length > 0 ? "Inget valt" : "Alla"}
          options={[[INNER_CITY, "Hela innerstan"], ...INNER_PARTS.map((part) => [part, part] as const)]}
          chosen={filters.municipalities}
          onChange={(next) => set({ municipalities: pickPlaces(filters.municipalities, next) })}
        />
        <Choice
          label="Kommun"
          none={filters.municipalities.length > 0 ? "Inget valt" : "Alla"}
          options={MUNICIPALITIES.map((m) => [m, m] as const)}
          chosen={filters.municipalities}
          onChange={(next) => set({ municipalities: pickPlaces(filters.municipalities, next) })}
        />
        <Choice
          label="Hyresvärd"
          options={ALL_LANDLORDS.filter((l) => !disabledSources.includes(l.id)).map((l) => [l.id, l.name] as const)}
          chosen={filters.sources}
          onChange={(sources) => set({ sources })}
        />
      </div>
    </>
  );
}
