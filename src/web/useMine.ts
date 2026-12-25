import { useEffect, useMemo, useRef, useState } from "react";
import { type Contact, CONTACTS } from "../shared/contacts.ts";
import type { Finances } from "../shared/income.ts";
import { EMPTY_PROFILE, type Profile } from "../shared/letter.ts";
import type { Remind } from "../shared/relay.ts";
import type { Listing } from "../shared/types.ts";
import { post } from "./post.ts";
import { useStored } from "./useStored.ts";

export interface Applied {
  at: string;
  title: string;
  area: string;
  sourceName: string;
  url: string;
}

interface ContactState {
  /** Månader mellan påminnelserna. */
  every: 1 | 2 | 3;
  /** Id → dag man senast hörde av sig. */
  last: Record<string, string>;
  hidden: string[];
  own: Contact[];
}

export interface ContactRow extends Contact {
  last: string | null;
  /** Null när man inte har hört av sig än. */
  next: string | null;
  due: boolean;
}

const day = (at: number | Date = new Date()) => new Date(at).toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}

/** Allt som är ens eget: sparat, sökt, uppgifter, kontakter och påminnelser. Ligger i webbläsaren. */
export function useMine(relay: string | null) {
  const [savedIds, setSavedIds] = useStored<string[]>("sparade", []);
  const [applied, setApplied] = useStored<Record<string, Applied>>("sokta", {});
  const [profile, setProfile] = useStored<Profile>("uppgifter", EMPTY_PROFILE, (stored) => ({ ...EMPTY_PROFILE, ...stored }));
  const [contacts, setContacts] = useStored<ContactState>("kontakter", { every: 1, last: {}, hidden: [], own: [] });
  /** started är dagen påminnelserna slogs på. */
  const [remind, setRemind] = useStored<{ address: string; started: string } | null>("paminn", null);
  const [failed, setFailed] = useState(false);

  const saved = useMemo(() => new Set(savedIds), [savedIds]);
  const today = day();
  const rows = useMemo<ContactRow[]>(
    () =>
      [...contacts.own, ...CONTACTS]
        .filter((c) => !contacts.hidden.includes(c.id))
        .map((c) => {
          const last = contacts.last[c.id] ?? null;
          const next = last ? addMonths(last, contacts.every) : null;
          return { ...c, last, next, due: next === null || next <= today };
        })
        .sort((a, b) => Number(b.due) - Number(a.due) || (a.next ?? "").localeCompare(b.next ?? "")),
    [contacts, today],
  );

  // Servern får bara id, namn och datum, och bara när något har ändrats.
  const content = useMemo(() => {
    if (!remind) return null;
    // Den man aldrig hört av sig till påminns man om tre dagar efter starten.
    const soon = day(Date.parse(`${remind.started}T12:00:00Z`) + 3 * 86_400_000);
    return { saved: savedIds.filter((id) => !applied[id]).slice(-40), contacts: rows.slice(0, 25).map((c): [string, string] => [c.name, c.next ?? soon]) };
  }, [remind, savedIds, applied, rows]);
  const signature = remind && content ? JSON.stringify([remind.address, content]) : null;
  const [sentSignature, setSentSignature] = useStored<string | null>("paminn-skickat", null);
  const latest = useRef(content);
  latest.current = content;

  const send = async (address: string, start: boolean, what: Pick<Remind, "saved" | "contacts" | "stop">) =>
    post({ type: "remind", address, start, ...what, at: Date.now() }, relay!);

  useEffect(() => {
    if (!relay || !remind || !signature || signature === sentSignature) return;
    const first = sentSignature === null;
    const timer = setTimeout(() => {
      send(remind.address, first, latest.current!)
        .then(() => (setSentSignature(signature), setFailed(false)))
        .catch(() => setFailed(true));
    }, first ? 0 : 3000);
    return () => clearTimeout(timer);
  }, [relay, remind, signature, sentSignature]);

  const startReminders = (address: string) => {
    setSentSignature(null);
    setFailed(false);
    setRemind({ address, started: day() });
  };
  const stopReminders = () => {
    if (relay && remind) void send(remind.address, false, { saved: [], contacts: [], stop: true }).catch(() => undefined);
    setRemind(null);
    setSentSignature(null);
  };

  const finances: Finances = {
    gross: Number(profile.gross) || null,
    net: Number(profile.net) || null,
    adults: profile.adults === "2" ? 2 : 1,
    children: Math.max(0, Math.round(Number(profile.children)) || 0),
  };

  return {
    saved,
    applied,
    profile,
    finances,
    contacts: rows,
    every: contacts.every,
    hiddenCount: contacts.hidden.length,
    dueCount: rows.filter((c) => c.due).length,
    reminders: { available: relay !== null, address: remind?.address ?? null, pending: signature !== sentSignature, failed, start: startReminders, stop: stopReminders },
    toggleSaved: (id: string) => setSavedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])),
    toggleApplied: (l: Listing) =>
      setApplied(({ [l.id]: before, ...rest }) =>
        before ? rest : { ...rest, [l.id]: { at: new Date().toISOString(), title: l.title, area: l.area, sourceName: l.sourceName, url: l.url } }),
    forgetApplied: (id: string) => setApplied(({ [id]: _, ...rest }) => rest),
    setProfile: (patch: Partial<Profile>) => setProfile((p) => ({ ...p, ...patch })),
    clearProfile: () => setProfile(EMPTY_PROFILE),
    setEvery: (every: 1 | 2 | 3) => setContacts((c) => ({ ...c, every })),
    markContacted: (id: string) => setContacts((c) => ({ ...c, last: { ...c.last, [id]: day() } })),
    undoContacted: (id: string) => setContacts((c) => ({ ...c, last: Object.fromEntries(Object.entries(c.last).filter(([key]) => key !== id)) })),
    hideContact: (id: string) => setContacts((c) => ({ ...c, own: c.own.filter((x) => x.id !== id), hidden: CONTACTS.some((x) => x.id === id) ? [...c.hidden, id] : c.hidden })),
    showHidden: () => setContacts((c) => ({ ...c, hidden: [] })),
    addContact: (contact: Omit<Contact, "id" | "own">) => setContacts((c) => ({ ...c, own: [...c.own, { ...contact, id: `egen-${Date.now().toString(36)}`, own: true }] })),
  };
}

export type Mine = ReturnType<typeof useMine>;
