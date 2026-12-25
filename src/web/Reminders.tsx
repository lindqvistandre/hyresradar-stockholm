import { type FormEvent, useState } from "react";
import { cleanAddress, isAddress } from "../shared/relay.ts";
import type { Mine } from "./useMine.ts";
import { useStored } from "./useStored.ts";

/** Slår på mejl om sista anmälningsdag och om kontakter. */
export function Reminders({ reminders }: { reminders: Mine["reminders"] }) {
  const [address, setAddress] = useStored("epost", "");
  const [invalid, setInvalid] = useState(false);
  if (!reminders.available) return null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const clean = cleanAddress(address);
    if (!isAddress(clean)) return setInvalid(true);
    reminders.start(clean);
  };

  return (
    <section className="reminders">
      <h2>Påminnelser via mejl</h2>
      {reminders.address ? (
        <>
          <p>
            På, till {reminders.address}. Du får ett mejl dagen innan en sparad lägenhet stänger, och när det är dags att höra av dig till en kontakt.
          </p>
          <p className="muted">Påminnelsen om sista dag gäller annonser där värden skriver ut ett datum.</p>
          <p role="status" className={reminders.failed ? "error-text" : "muted"}>
            {reminders.failed ? "Den senaste ändringen gick inte iväg. Den skickas igen nästa gång du ändrar något eller öppnar sidan." : reminders.pending ? "Sparar ändringar" : "Allt är sparat. En bekräftelse kommer första gången."}
          </p>
          <button type="button" className="link" onClick={reminders.stop}>Stäng av påminnelser</button>
        </>
      ) : (
        <form onSubmit={submit} noValidate className="mail-form">
          <p>Få ett mejl dagen innan en sparad lägenhet stänger, och när det är dags att höra av dig till en kontakt.</p>
          <label className="field">
            Din e-postadress
            <input type="email" autoComplete="email" inputMode="email" placeholder="namn@exempel.se" value={address} onChange={(e) => { setAddress(e.target.value); setInvalid(false); }} aria-describedby="paminnfel" />
          </label>
          <button type="submit" className="primary">Slå på påminnelser</button>
          <p id="paminnfel" role="status" className="error-text">{invalid && "Adressen ser inte rätt ut. Kontrollera stavningen."}</p>
        </form>
      )}
    </section>
  );
}
