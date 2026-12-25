import { type FormEvent, useState } from "react";
import { letterFor, mailLink, missing } from "../shared/letter.ts";
import { dayMonth } from "./format.ts";
import { Reminders } from "./Reminders.tsx";
import type { ContactRow, Mine } from "./useMine.ts";

const dateText = (date: string) => dayMonth(`${date}T12:00:00Z`);

function Card({ contact: c, mine }: { contact: ContactRow; mine: Mine }) {
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");
  const letter = letterFor(c, mine.profile);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(letter.body);
      setCopied("yes");
      setTimeout(() => setCopied("no"), 4000);
    } catch {
      setCopied("failed");
    }
  };
  return (
    <li>
      <div className="source-head">
        <h3>{c.name}</h3>
        {c.due && <span className="due">{c.last ? "Dags igen" : "Inte kontaktad"}</span>}
      </div>
      {c.place && <p>{c.place}</p>}
      {c.how && <p className="muted">{c.how}</p>}
      {c.post && <p>Adress: {c.post}</p>}
      {c.last && <p>Kontaktad {dateText(c.last)}. {c.due ? "" : `Påminnelse ${dateText(c.next!)}.`}</p>}
      <div className="actions">
        {c.email && <a className={c.due ? "primary" : "quiet"} href={mailLink(c.email, letter)}>Skriv mejl</a>}
        {(c.email || c.post) && <button type="button" className="quiet" onClick={copy}>{copied === "yes" ? "Brevet är kopierat" : "Kopiera brevet"}</button>}
        {c.phone && <a className="quiet" href={`tel:${c.phone.replace(/[^\d+]/g, "")}`}>Ring {c.phone}</a>}
        {c.url && <a className="quiet" href={c.url} target="_blank" rel="noopener noreferrer">{c.email || c.post || c.phone ? "Hemsida" : "Öppna sidan"}</a>}
      </div>
      {copied === "failed" && <textarea readOnly rows={8} value={letter.body} aria-label="Brevet, att kopiera" onFocus={(e) => e.target.select()} />}
      <div className="actions">
        {c.last && !c.due ? (
          <button type="button" className="link" onClick={() => mine.undoContacted(c.id)}>Ångra kontaktad</button>
        ) : (
          <button type="button" className="quiet" onClick={() => mine.markContacted(c.id)}>Jag har hört av mig</button>
        )}
        <button type="button" className="link" onClick={() => mine.hideContact(c.id)}>Ta bort<span className="sr"> {c.name}</span></button>
      </div>
    </li>
  );
}

const EMPTY = { name: "", email: "", phone: "", url: "", how: "" };

function AddContact({ onAdd }: { onAdd: Mine["addContact"] }) {
  const [draft, setDraft] = useState(EMPTY);
  const field = (key: keyof typeof EMPTY) => ({ value: draft[key], onChange: (e: { target: { value: string } }) => setDraft({ ...draft, [key]: e.target.value }) });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const url = draft.url.trim();
    // Bara vanliga webbadresser, så att en länk aldrig kan köra kod.
    const safe = url && !/^https?:\/\//i.test(url) ? `https://${url.replace(/^[a-z][a-z0-9+.-]*:(?!\d)/i, "")}` : url;
    onAdd({ name: draft.name.trim(), place: "", how: draft.how.trim(), email: draft.email.trim() || undefined, phone: draft.phone.trim() || undefined, url: safe });
    setDraft(EMPTY);
  };
  return (
    <details className="choice add">
      <summary>Lägg till en egen kontakt</summary>
      <form onSubmit={submit}>
        <label className="field">Namn<input type="text" required maxLength={40} {...field("name")} /></label>
        <label className="field">E-post<input type="email" {...field("email")} /></label>
        <label className="field">Telefon<input type="tel" {...field("phone")} /></label>
        <label className="field">Webbplats<input type="text" inputMode="url" {...field("url")} /></label>
        <label className="field">Anteckning<input type="text" maxLength={200} {...field("how")} /></label>
        <button type="submit" className="primary">Lägg till</button>
      </form>
    </details>
  );
}

export function Contacts({ mine }: { mine: Mine }) {
  const lacking = missing(mine.profile);
  return (
    <section>
      <h2>Värdar att kontakta själv</h2>
      <p className="intro">Små privata värdar som sällan eller aldrig annonserar. Hör av dig med jämna mellanrum, så håller listan reda på när det är dags igen.</p>

      {lacking.length > 0 && (
        <p className="notice">
          Brevet blir bättre om du först fyller i {lacking.length === 1 ? lacking[0] : `${lacking.slice(0, -1).join(", ")} och ${lacking.at(-1)}`} på <a href="#mina">Min sida</a>.
        </p>
      )}

      <label className="every">
        Påminn mig
        <select value={mine.every} onChange={(e) => mine.setEvery(Number(e.target.value) as 1 | 2 | 3)}>
          <option value={1}>varje månad</option>
          <option value={2}>varannan månad</option>
          <option value={3}>var tredje månad</option>
        </select>
      </label>

      <ul className="sources">{mine.contacts.map((contact) => <Card key={contact.id} contact={contact} mine={mine} />)}</ul>
      {mine.hiddenCount > 0 && <button type="button" className="link" onClick={mine.showHidden}>Visa {mine.hiddenCount} {mine.hiddenCount === 1 ? "borttagen" : "borttagna"} igen</button>}
      <AddContact onAdd={mine.addContact} />
      <Reminders reminders={mine.reminders} />
    </section>
  );
}
