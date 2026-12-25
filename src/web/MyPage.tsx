import { maxRent, policyOf, ruleText } from "../shared/income.ts";
import { type Profile, standardLetter } from "../shared/letter.ts";
import type { ListingsFile } from "../shared/types.ts";
import { dayMonth, number } from "./format.ts";
import { ListingRow } from "./ListingRow.tsx";
import { Reminders } from "./Reminders.tsx";
import type { Mine } from "./useMine.ts";

interface TextField {
  key: Exclude<keyof Profile, "showIncome" | "custom" | "adults">;
  label: string;
  type?: "text" | "email" | "tel" | "number";
  placeholder?: string;
  auto?: string;
}

const ABOUT: TextField[] = [
  { key: "name", label: "Namn", auto: "name" },
  { key: "phone", label: "Telefon", type: "tel", auto: "tel" },
  { key: "email", label: "E-post", type: "email", auto: "email" },
  { key: "address", label: "Hemadress", auto: "street-address" },
  { key: "work", label: "Arbete och anställning", placeholder: "Undersköterska, tillsvidare sedan 2021" },
  { key: "home", label: "Så bor jag i dag", placeholder: "Andrahand, avtalet går ut i juni" },
  { key: "reason", label: "Varför jag söker" },
  { key: "stay", label: "Hur länge jag vill bo kvar", placeholder: "Tills vidare" },
  { key: "pets", label: "Husdjur och rökning", placeholder: "Inga husdjur, röker inte" },
  { key: "reference", label: "Tidigare hyresvärd eller referens" },
];
const WISH: TextField[] = [
  { key: "areas", label: "Område", placeholder: "Stockholms innerstad" },
  { key: "rooms", label: "Storlek", placeholder: "1–2 rum, minst 35 m²" },
  { key: "maxRent", label: "Högsta hyra per månad", type: "number" },
  { key: "moveIn", label: "När jag kan flytta in", placeholder: "Efter tre månaders uppsägning" },
];

export function MyPage({ data, mine, now }: { data: ListingsFile; mine: Mine; now: number }) {
  const { profile: p, setProfile, finances } = mine;
  const input = ({ key, label, type = "text", placeholder, auto }: TextField) => (
    <label key={key} className="field">
      {label}
      <input type={type} inputMode={type === "number" ? "numeric" : undefined} min={type === "number" ? 0 : undefined} placeholder={placeholder} autoComplete={auto ?? "off"} value={p[key]} onChange={(e) => setProfile({ [key]: e.target.value })} />
    </label>
  );
  const saved = data.listings.filter((l) => mine.saved.has(l.id) && !mine.applied[l.id]).sort((a, b) => (a.applyBy ?? "9").localeCompare(b.applyBy ?? "9"));
  const applied = Object.entries(mine.applied).sort(([, a], [, b]) => b.at.localeCompare(a.at));
  const active = new Set(data.listings.map((l) => l.id));
  const landlords = data.sources.filter((s) => s.status !== "disabled");
  const generated = standardLetter(p);

  return (
    <div className="mine">
      <section>
        <h2>Sparade lägenheter</h2>
        {saved.length === 0 ? (
          <p className="intro">Inget sparat än. Tryck på Spara på en lägenhet, så hamnar den här med den som stänger först överst.</p>
        ) : (
          <ul className="listings">{saved.map((l) => <ListingRow key={l.id} listing={l} now={now} saved finances={finances} onSave={mine.toggleSaved} onApply={mine.toggleApplied} />)}</ul>
        )}
      </section>

      <section>
        <h2>Sökta lägenheter</h2>
        {applied.length === 0 ? (
          <p className="intro">Tryck på Markera som sökt när du anmält intresse hos värden, så håller du reda på vad du sökt.</p>
        ) : (
          <ul className="applied">
            {applied.map(([id, a]) => (
              <li key={id}>
                <div>
                  <h3><a href={a.url} target="_blank" rel="noopener noreferrer">{a.title}, {a.area}</a></h3>
                  <p className="muted">{a.sourceName}. Sökt {dayMonth(a.at)}. {active.has(id) ? "Ligger fortfarande ute." : "Annonsen är borta."}</p>
                </div>
                <button type="button" className="link" onClick={() => mine.forgetApplied(id)}>Ta bort<span className="sr"> {a.title}</span></button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Reminders reminders={mine.reminders} />

      <section>
        <h2>Räcker inkomsten?</h2>
        <p className="intro">Skriv hushållets inkomst per månad, så visas på varje lägenhet om den räcker enligt värdens krav.</p>
        <div className="fields">
          {input({ key: "gross", label: "Före skatt, kr", type: "number" })}
          {input({ key: "net", label: "Efter skatt, kr", type: "number" })}
          <label className="field">
            Vuxna
            <select value={p.adults} onChange={(e) => setProfile({ adults: e.target.value as Profile["adults"] })}><option value="1">1</option><option value="2">2</option></select>
          </label>
          {input({ key: "children", label: "Barn", type: "number" })}
        </div>
        <ul className="income">
          {landlords.map((source) => {
            const policy = policyOf(source.id);
            const limit = policy && maxRent(policy.rule, finances);
            return (
              <li key={source.id}>
                <div className="source-head">
                  <h3>{source.name}</h3>
                  {limit !== null && <strong>{limit > 0 ? `Hyra upp till ${number(limit)} kr` : "Räcker inte"}</strong>}
                </div>
                <p>{policy ? ruleText(policy.rule) : "Inget inkomstkrav hittades på hemsidan. Fråga värden."}{policy?.extra && ` ${policy.extra}`}</p>
                {policy && <a className="muted" href={policy.url} target="_blank" rel="noopener noreferrer">Läs kravet</a>}
              </li>
            );
          })}
        </ul>
        <p className="muted note-text">Kraven lästes 25 december 2026 och kan ha ändrats. Det är en första koll, värden gör alltid en egen bedömning. De flesta tar även kreditupplysning.</p>
      </section>

      <section>
        <h2>Min intresseanmälan</h2>
        <p className="intro">Fyll i det du vill berätta. Tomma fält hoppas över. Uppgifterna stannar i den här webbläsaren och skickas inte till sidan. Skriv aldrig personnummer här eller i mejl.</p>
        <div className="form-grid">{ABOUT.map(input)}</div>
        <h3>Jag söker</h3>
        <div className="form-grid">{WISH.map(input)}</div>
        <label className="field">
          Om mig
          <textarea rows={4} placeholder="Några meningar om vem du är och hur du är som granne" value={p.about} onChange={(e) => setProfile({ about: e.target.value })} />
        </label>
        <label className="check"><input type="checkbox" checked={p.showIncome} onChange={(e) => setProfile({ showIncome: e.target.checked })} />Ta med inkomsten före skatt i brevet</label>

        <label className="field letter">
          Brevet
          <textarea rows={16} value={p.custom ?? generated} onChange={(e) => setProfile({ custom: e.target.value })} />
          <span className="muted">{p.custom === null ? "Skrivs av sig själv när du fyller i fälten. Du kan också ändra direkt i texten." : "Du har ändrat i texten, så den följer inte längre fälten ovan."}</span>
        </label>
        <div className="actions">
          <a className="primary" href="#kontakter">Skicka till en värd</a>
          {p.custom !== null && <button type="button" className="quiet" onClick={() => setProfile({ custom: null })}>Återställ texten</button>}
          <button type="button" className="link" onClick={() => confirm("Radera dina uppgifter och brevet från den här webbläsaren?") && mine.clearProfile()}>Radera mina uppgifter</button>
        </div>
      </section>
    </div>
  );
}
