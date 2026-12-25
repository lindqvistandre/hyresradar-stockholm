import { useCallback, useEffect, useMemo, useState } from "react";
import type { ListingsFile } from "../shared/types.ts";
import { ago, hoursSince, time } from "./format.ts";
import { applyFilters, DEFAULT_FILTERS, type Filters } from "./filters.ts";
import { keyFromLink, loadListings, rememberedKey, rememberKey } from "./data.ts";
import { FilterPanel } from "./FilterPanel.tsx";
import { Invite } from "./Invite.tsx";
import { ListingRow } from "./ListingRow.tsx";
import { ManualList, NameBoard, SourceDetails } from "./Landlords.tsx";
import { Contacts } from "./Contacts.tsx";
import { Leave } from "./MailSignup.tsx";
import { MyPage } from "./MyPage.tsx";
import { Notify } from "./Notify.tsx";
import { Unlock } from "./Unlock.tsx";
import { useMine } from "./useMine.ts";
import { useStored } from "./useStored.ts";

type View = "lagenheter" | "mina" | "kontakter" | "notiser" | "hyresvardar" | "borttagna";
const VIEWS: [View, string][] = [
  ["lagenheter", "Lägenheter"],
  ["mina", "Min sida"],
  ["kontakter", "Kontakter"],
  ["notiser", "Notiser"],
  ["hyresvardar", "Värdar"],
  ["borttagna", "Nyss borta"],
];
const viewFromHash = (): View => VIEWS.find(([id]) => `#${id}` === location.hash)?.[0] ?? "lagenheter";

// Läses en gång när sidan laddas, eftersom nyckeln samtidigt tas bort ur adressfältet.
const leaveLink = location.hash.match(/^#avsluta=(.+)$/)?.[1] ?? null;
const linkedKey = __LOCKED__ ? keyFromLink() : null;
if (linkedKey) rememberKey(linkedKey);
const initialKey = () => (__LOCKED__ ? (linkedKey ?? rememberedKey()) : null);

export function App() {
  const [data, setData] = useState<ListingsFile | null>(null);
  const [failed, setFailed] = useState(false);
  const [key, setKey] = useState(initialKey);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<"wrong-key" | "network" | null>(null);
  const [now, setNow] = useState(Date.now);
  const [view, setView] = useState<View>(viewFromHash);
  const [filters, setFilters] = useStored<Filters>("filter", DEFAULT_FILTERS, (stored) => ({ ...DEFAULT_FILTERS, ...stored }));
  const mine = useMine(data?.mailRelay ?? null);
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme ?? "dark");

  const load = useCallback(async () => {
    if (__LOCKED__ && !key) return;
    setBusy(true);
    try {
      const result = await loadListings(key);
      if (result === "wrong-key") {
        // Nyckeln är fel eller har dragits tillbaka. Visa inte heller det som redan hämtats.
        rememberKey(null);
        setKey(null);
        setData(null);
        setProblem("wrong-key");
      } else {
        setData(result);
        setProblem(null);
      }
      setFailed(false);
    } catch {
      setFailed(true);
      setProblem("network");
    }
    setBusy(false);
    setNow(Date.now());
  }, [key]);

  const unlock = (value: string, remember: boolean) => {
    rememberKey(remember ? value : null);
    setProblem(null);
    if (value === key) void load();
    else setKey(value);
  };
  const logOut = () => {
    rememberKey(null);
    setKey(null);
    setData(null);
    setProblem(null);
  };

  useEffect(() => {
    void load();
    const refresh = setInterval(load, 5 * 60_000);
    const tick = setInterval(() => setNow(Date.now()), 60_000);
    const onVisible = () => document.visibilityState === "visible" && void load();
    const onHash = () => {
      if (location.hash.startsWith("#avsluta=")) return location.reload();
      const linked = keyFromLink();
      if (linked) unlock(linked, true);
      setView(viewFromHash());
    };
    document.addEventListener("visibilitychange", onVisible);
    addEventListener("hashchange", onHash);
    return () => {
      clearInterval(refresh);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
      removeEventListener("hashchange", onHash);
    };
  }, [load]);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    setTheme(next);
    try {
      localStorage.setItem("tema", next);
    } catch {
      // Temat gäller då bara den här gången.
    }
  };
  const showSource = (source: string) => {
    setFilters({ ...DEFAULT_FILTERS, sources: [source] });
    location.hash = "lagenheter";
    scrollTo({ top: 0 });
  };

  const shown = useMemo(() => (data ? applyFilters(data.listings, filters, mine.saved, mine.applied) : []), [data, filters, mine.saved, mine.applied]);
  const fresh = data?.listings.filter((l) => l.isNew).length ?? 0;
  const watched = data?.sources.filter((s) => s.status !== "disabled") ?? [];
  const failing = watched.filter((s) => s.status === "error");
  // Två missade nattkontroller i rad betyder att något har stannat.
  const stale = data ? hoursSince(data.updatedAt, now) > (data.settings.nightIntervalMinutes * 2) / 60 : false;

  if (leaveLink) return <Leave link={leaveLink} />;
  if (__LOCKED__ && !data) return <Unlock busy={busy} problem={problem} onUnlock={unlock} />;

  return (
    <>
      <header className="top">
        <div className="wrap">
          <div className="top-row">
            <a className="brand" href="#lagenheter">Hyresradar Stockholm</a>
            <div className="top-actions">
              <button type="button" className="quiet" onClick={toggleTheme}>{theme === "dark" ? "Ljust tema" : "Mörkt tema"}</button>
              {__LOCKED__ && key && <Invite link={key} />}
            </div>
          </div>
          {data && (
            <>
              <h1>
                {data.listings.length} {data.listings.length === 1 ? "lägenhet" : "lägenheter"} att söka utan kötid
                {fresh > 0 && <>, {fresh} {fresh === 1 ? "ny" : "nya"} senaste dygnet</>}
              </h1>
              <p className="lede">
                Privata hyresvärdar i Stockholms län. Kontrollerade kl. {time(data.updatedAt)}, {ago(data.updatedAt, now)}.{" "}
                <a className="health" href="#hyresvardar">
                  <span className={`dot ${failing.length ? "error" : "ok"}`} aria-hidden="true" />
                  {failing.length === 0
                    ? `Alla ${watched.length} hyresvärdar svarade`
                    : `${failing.length} av ${watched.length} hyresvärdar kunde inte läsas`}
                </a>
              </p>
            </>
          )}
          <nav aria-label="Vyer">
            {VIEWS.map(([id, label]) => (
              <a key={id} href={`#${id}`} aria-current={view === id ? "page" : undefined}>{label}{id === "kontakter" && mine.dueCount > 0 && <span className="tab-count">{mine.dueCount}<span className="sr"> att höra av sig till</span></span>}</a>
            ))}
          </nav>
        </div>
      </header>

      <main className="wrap">
        {stale && data && (
          <p className="notice" role="status">
            Uppgifterna är från {ago(data.updatedAt, now).replace("för ", "").replace(" sedan", "")} tillbaka i tiden. Kontrollera hos hyresvärden att lägenheten finns kvar.
          </p>
        )}
        {!data && !failed && <p className="empty">Hämtar lägenheter</p>}
        {!data && failed && (
          <div className="empty">
            <p>Det gick inte att hämta lägenheterna. Kontrollera din anslutning och försök igen.</p>
            <button type="button" className="primary" onClick={load}>Försök igen</button>
          </div>
        )}

        {data && view === "lagenheter" && (
          <div className="columns">
            <section aria-label="Lägenheter">
              <FilterPanel data={data} filters={filters} onChange={setFilters} shown={shown.length} />
              {shown.length === 0 ? (
                <div className="empty">
                  <p>
                    {data.listings.length === 0
                      ? "Inga lägenheter ligger ute just nu. Sidan uppdateras av sig själv när något dyker upp."
                      : "Inga lägenheter matchar dina filter just nu. Slå på en notis med samma val, så får du veta när något dyker upp."}
                  </p>
                  {data.listings.length > 0 && (
                    <div className="actions">
                      <a className="primary" href="#notiser">Få notis</a>
                      <button type="button" className="quiet" onClick={() => setFilters({ ...DEFAULT_FILTERS, sort: filters.sort })}>Rensa filter</button>
                    </div>
                  )}
                </div>
              ) : (
                <ul className="listings">
                  {shown.map((listing) => (
                    <ListingRow key={listing.id} listing={listing} now={now} saved={mine.saved.has(listing.id)} onSave={mine.toggleSaved} appliedAt={mine.applied[listing.id]?.at} onApply={mine.toggleApplied} finances={mine.finances} />
                  ))}
                </ul>
              )}
            </section>
            <aside>
              <NameBoard sources={watched} now={now} onSelect={showSource} />
            </aside>
          </div>
        )}

        {data && view === "mina" && <MyPage data={data} mine={mine} now={now} />}
        {data && view === "kontakter" && <Contacts mine={mine} />}

        {data && view === "hyresvardar" && (
          <>
            <div className="board-inline"><NameBoard sources={watched} now={now} onSelect={showSource} /></div>
            <SourceDetails data={data} now={now} onSelect={showSource} />
            <ManualList />
          </>
        )}

        {data && view === "borttagna" && (
          <section>
            <h2>Annonser som försvunnit de senaste 14 dagarna</h2>
            <p className="intro">Bra för att se vad som brukar släppas och hur länge det ligger ute.</p>
            {data.recentlyRemoved.length === 0 ? (
              <p className="empty">Ingen annons har försvunnit sedan bevakningen började.</p>
            ) : (
              <ul className="listings">
                {data.recentlyRemoved.map((listing) => <ListingRow key={listing.id} listing={listing} now={now} />)}
              </ul>
            )}
          </section>
        )}

        {data && view === "notiser" && <Notify data={data} filters={filters} onChange={setFilters} />}
      </main>

      <footer className="wrap">
        <p>
          Du söker alltid direkt hos hyresvärden. Betala aldrig för ett hyreskontrakt, det är olagligt att ta betalt för det.
        </p>
        {__LOCKED__ && <p>Alla som får inbjudningslänken kan öppna sidan. <button type="button" className="link" onClick={logOut}>Logga ut från den här enheten</button></p>}
        <p>
          {!__LOCKED__ && <a href="./data/feed.xml">RSS med nya lägenheter</a>} <a href={`https://github.com/${__REPO__}`}>Källkod och inställningar</a>
        </p>
      </footer>
    </>
  );
}
