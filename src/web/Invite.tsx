import { useState } from "react";
import { inviteLink } from "./data.ts";

/** Delar länken med telefonens delningsmeny, eller kopierar den. */
export function Invite({ link }: { link: string }) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const url = inviteLink(link);

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "Hyresradar Stockholm", url });
        return;
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
      setTimeout(() => setState("idle"), 4000);
    } catch {
      setState("manual");
    }
  };

  return (
    <>
      <button type="button" className="quiet" onClick={share}>{state === "copied" ? "Länken är kopierad" : "Bjud in"}</button>
      {state === "manual" && (
        <label className="invite-manual">
          Kopiera länken
          <input type="text" readOnly value={url} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </>
  );
}
