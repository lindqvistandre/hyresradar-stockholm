import { type FormEvent, useState } from "react";
import { cleanAddress, isAddress } from "../shared/relay.ts";
import { post } from "./post.ts";
import { useStored } from "./useStored.ts";

interface Props {
  secret: string;
  code: string;
  /** Minuter till nästa kontroll, som mest. */
  wait: number;
}

export function MailSignup({ secret, code, wait }: Props) {
  const [address, setAddress] = useStored("epost", "");
  const [sent, setSent] = useState<{ address: string; code: string } | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "invalid" | "failed">("idle");
  const done = sent !== null && sent.code === code && sent.address === cleanAddress(address);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const clean = cleanAddress(address);
    if (!isAddress(clean)) return setState("invalid");
    setState("busy");
    try {
      await post({ type: "join", address: clean, code, at: Date.now() }, secret);
      setSent({ address: clean, code });
      setState("idle");
    } catch {
      setState("failed");
    }
  };

  return (
    <form onSubmit={submit} noValidate className="mail-form">
      <label className="field">
        Din e-postadress
        <input type="email" name="email" autoComplete="email" inputMode="email" placeholder="namn@exempel.se" value={address} onChange={(e) => { setAddress(e.target.value); setState("idle"); }} aria-describedby="mejlstatus" />
      </label>
      <button type="submit" className="primary" disabled={state === "busy" || done}>{state === "busy" ? "Skickar" : done ? "Anmäld" : "Få mejl"}</button>
      <p id="mejlstatus" role="status" className={state === "invalid" || state === "failed" ? "error-text" : undefined}>
        {state === "invalid" && "Adressen ser inte rätt ut. Kontrollera stavningen."}
        {state === "failed" && "Anmälan gick inte iväg. Kontrollera din anslutning och försök igen."}
        {state === "idle" && done && `Klart. En bekräftelse kommer till ${sent.address}, oftast inom ${wait} minuter. Titta i skräpposten om den inte syns.`}
      </p>
    </form>
  );
}

/** Sidan bakom länken "Avsluta" i mejlen. Fungerar utan att man är inloggad. */
export function Leave({ link }: { link: string }) {
  const [secret, token] = link.split(".");
  const [state, setState] = useState<"idle" | "busy" | "done" | "failed">("idle");
  const leave = async () => {
    setState("busy");
    try {
      if (!secret || !token) throw new Error("Ofullständig länk");
      await post({ type: "leave", token, at: Date.now() }, secret);
      // Annars tror den här webbläsaren att påminnelserna fortfarande är på.
      try {
        localStorage.removeItem("paminn");
        localStorage.removeItem("paminn-skickat");
      } catch {
        // Inget var sparat.
      }
      setState("done");
    } catch {
      setState("failed");
    }
  };
  return (
    <main className="wrap unlock">
      <h1>Avsluta mejlen?</h1>
      {state === "done" ? (
        <p role="status">Klart. Din adress raderas vid nästa kontroll, oftast inom en timme.</p>
      ) : (
        <>
          <p>Du får inga fler mejl om nya lägenheter eller påminnelser, och din adress raderas.</p>
          <div className="actions"><button type="button" className="primary" onClick={leave} disabled={state === "busy"}>{state === "busy" ? "Avslutar" : "Avsluta mejlen"}</button></div>
          {state === "failed" && <p className="error-text" role="alert">Det gick inte. Kontrollera att hela länken kom med och försök igen.</p>}
        </>
      )}
    </main>
  );
}
