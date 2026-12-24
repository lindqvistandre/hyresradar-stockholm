import { type FormEvent, useState } from "react";

interface Props {
  busy: boolean;
  /** Vad som gick fel vid förra försöket. */
  problem: "wrong-key" | "network" | null;
  onUnlock: (key: string, remember: boolean) => void;
}

export function Unlock({ busy, problem, onUnlock }: Props) {
  const [key, setKey] = useState("");
  const [remember, setRemember] = useState(true);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (key.trim()) onUnlock(key.trim(), remember);
  };
  return (
    <main className="wrap unlock">
      <h1>Hyresradar Stockholm</h1>
      <p>Sidan är privat. Öppna din personliga länk eller skriv in din nyckel.</p>
      <form onSubmit={submit}>
        <input type="text" name="username" autoComplete="username" value="Hyresradar" readOnly hidden />
        <label className="field">
          Nyckel
          <input type="password" name="password" autoComplete="current-password" autoCapitalize="none" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} aria-describedby="problem" autoFocus />
        </label>
        <label className="check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          Kom ihåg mig på den här enheten
        </label>
        <p id="problem" className="error-text" role="alert">
          {problem === "wrong-key" && "Nyckeln passar inte. Kontrollera stora och små bokstäver, eller be om en ny länk."}
          {problem === "network" && "Sidan kunde inte hämtas. Kontrollera din anslutning och försök igen."}
        </p>
        <button type="submit" className="primary" disabled={busy}>{busy ? "Låser upp" : "Lås upp"}</button>
      </form>
    </main>
  );
}
