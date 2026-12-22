"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { showtimes } from "@/lib/catalog";

// Each genre has its own colour in the grid and on the filter chips.
const genres = [
  { id: "nollywood", name: "Nollywood", eventColor: "#e3182d" },
  { id: "bollywood", name: "Bollywood", eventColor: "#f2a516" },
  { id: "hollywood", name: "Hollywood", eventColor: "#4696ff" },
  { id: "kdrama", name: "K-drama", eventColor: "#9b6bff" },
  { id: "adult", name: "18+", eventColor: "#b91c1c" },
  { id: "anime", name: "Anime", eventColor: "#ff8a3d" },
  { id: "documentary", name: "Documentary", eventColor: "#2bb7a8" },
];

type Premiere = {
  id: string;
  name: string;
  resourceId: string;
  startDate: string;
  minutes: number;
  studio: string;
  tagline: string;
  audio: string[];
};

// Bookable screenings come from the catalogue; the rest are announced titles with tickets coming soon.
// All films and studios are invented. Times are UTC, so every viewer sees their own local time.
const taglines: Record<string, string> = {
  "tide-of-lagos-2026-11-01": "A ferry captain, a storm and the last crossing of the night.",
  "monsoon-hearts-2026-11-01": "Two wedding singers, one monsoon, a hundred songs.",
  "the-last-harmattan-2026-11-01": "When the dust settles over Kano, someone will not come home.",
  "orbit-zero-2026-11-01": "Six astronauts wake up with no record of the launch.",
  "the-kano-ledger-2026-11-02": "An accountant finds one number that could topple a city.",
  "red-earth-2026-11-02": "A drought, a debt and a family that will not sell the land.",
  "velvet-hour-2026-11-02": "One Paris hotel bar, one night, verified adults only.",
  "seoul-after-rain-2026-11-03": "Two strangers share one umbrella and a very long night.",
  "lagos-lights-2026-11-04": "One night on the island, three hustles, no sleep.",
};
const genreOf = (s: (typeof showtimes)[number]) =>
  s.adult ? "adult" : s.category === "K-Drama" ? "kdrama" : s.category === "Bollywood" ? "bollywood" : s.category === "Hollywood" ? "hollywood" : "nollywood";
// The calendar opens on today's week (or the first premiere, if that is later).
const opened = Date.now();
const code = (lang?: string) => (lang ?? "English").slice(0, 2).toUpperCase();

const premieres: Premiere[] = [
  ...showtimes.map((s) => ({
    id: s.id, name: s.encoreOf ? `${s.film} · encore` : s.film, resourceId: genreOf(s), startDate: s.startsAt, minutes: s.runtimeMin ?? 120, studio: s.studio,
    tagline: taglines[s.encoreOf ?? s.id] ?? "", audio: [code(s.language), ...(s.dubs ? [`+${s.dubs} dubs`] : [])],
  })),
  { id: "paper-moon-riders", name: "Paper Moon Riders", resourceId: "anime", startDate: "2026-11-05T16:00:00Z", minutes: 100, studio: "Kumo Frame Studio", tagline: "Couriers on kites racing a storm across the sky city.", audio: ["JA", "EN"] },
  { id: "the-last-glacier", name: "The Last Glacier", resourceId: "documentary", startDate: "2026-11-06T19:00:00Z", minutes: 90, studio: "North Ledger Films", tagline: "A year on the ice with the people who measure it.", audio: ["EN"] },
  { id: "seoul-after-rain-encore", name: "Seoul After Rain · encore", resourceId: "kdrama", startDate: "2026-11-07T09:00:00Z", minutes: 110, studio: "Hanbit Story House", tagline: "Missed it? One more screening for late risers.", audio: ["KO", "EN"] },
];

const bookable = new Map(showtimes.map((s) => [s.id, s]));
const colorOf = (id: string) => genres.find((g) => g.id === id)?.eventColor ?? "#e3182d";
const time = (d: Date) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const day = (d: Date) => d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
const hm = (m: number) => `${Math.floor(m / 60)}h ${m % 60}m`;

// The week grid runs from 08:00 to midnight, 64px an hour, Monday first.
const DAY_START = 8;
const DAY_END = 24;
const HOUR_PX = 64;

type Mode = "agenda" | "week" | "month";
type Ev = Premiere & { start: Date; end: Date; onSale: boolean };

const midnight = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mondayOf = (d: Date) => { const x = midnight(d); return addDays(x, -((x.getDay() + 6) % 7)); };
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const price = (id: string) => { const s = bookable.get(id); return s ? `${s.price.currency} ${s.price.value}` : null; };

// Side-by-side columns for premieres that overlap on the same day.
function lanes(list: Ev[]) {
  const out = new Map<string, { col: number; cols: number }>();
  const sorted = [...list].sort((a, b) => +a.start - +b.start);
  let group: Ev[] = [];
  let groupEnd = 0;
  const cols: number[] = [];
  const flush = () => {
    const n = Math.max(1, ...group.map((e) => (out.get(e.id)?.col ?? 0) + 1));
    group.forEach((e) => out.set(e.id, { col: out.get(e.id)!.col, cols: n }));
    group = []; cols.length = 0;
  };
  for (const e of sorted) {
    if (group.length && +e.start >= groupEnd) flush();
    let col = cols.findIndex((end) => end <= +e.start);
    if (col < 0) { col = cols.length; cols.push(+e.end); } else cols[col] = +e.end;
    out.set(e.id, { col, cols: 1 });
    group.push(e);
    groupEnd = Math.max(groupEnd, +e.end);
  }
  if (group.length) flush();
  return out;
}

// Overlapping premieres fan out like cards: each later one sits a step to the right, on top.
const cascade = (col: number, cols: number) => (cols < 2 ? 0 : col * Math.min(24, 54 / (cols - 1)));

type Picked = { id: string; x: number; y: number; flip: boolean; pinned: boolean };

function Details({ e }: { e: Ev }) {
  const p = price(e.id);
  return (
    <div className="ec-tip">
      <strong>{e.name}</strong>
      <p className="ec-tip-studio">{e.studio}</p>
      {e.tagline && <p>{e.tagline}</p>}
      <p className="ec-tip-when">{day(e.start)} · {time(e.start)} your time · {hm(e.minutes)}</p>
      <p className="ec-tip-audio">Audio: {e.audio.join(", ")}</p>
      {p ? <a className="ec-tip-cta" href={`/checkout?film=${e.id}`}>Get a seat · {p}</a> : <span className="ec-tip-soon">Tickets open soon</span>}
    </div>
  );
}

// One premiere in any view. On sale = a link to checkout; announced = a button that pins its details.
// Hover or focus shows the details beside the premiere.
function Chip({ e, compact, style, onPick, picked }: { e: Ev; compact?: boolean; style?: React.CSSProperties; onPick: (id: string | null, el?: HTMLElement, pin?: boolean) => void; picked: boolean }) {
  const p = price(e.id);
  const body = compact ? (
    <span className="ec-ev-title">{time(e.start)} {e.name}</span>
  ) : (
    <>
      <span className="ec-ev-title">{e.name}</span>
      <span className="ec-ev-meta">{time(e.start)} · {hm(e.minutes)} · {e.studio}</span>
      <span className="ec-ev-foot">
        <span className={p ? "ec-pill sale" : "ec-pill"}>{p ?? "Soon"}</span>
        {e.audio.map((a) => <span key={a} className="ec-lang">{a}</span>)}
      </span>
    </>
  );
  const common = {
    className: `ec-ev${compact ? " compact" : ""}${e.onSale ? " on-sale" : " soon"}${picked ? " picked" : ""}`,
    style: { ["--ev" as string]: colorOf(e.resourceId) },
    onMouseEnter: (ev: React.MouseEvent<HTMLElement>) => onPick(e.id, ev.currentTarget),
    onMouseLeave: () => onPick(null),
    onFocus: (ev: React.FocusEvent<HTMLElement>) => onPick(e.id, ev.currentTarget),
    onBlur: () => onPick(null),
    "aria-label": `${e.name}, ${day(e.start)} ${time(e.start)}${p ? `, ${p}` : ", tickets open soon"}`,
  };
  return (
    <div className="ec-ev-wrap" style={style}>
      {e.onSale ? (
        <a href={`/checkout?film=${e.id}`} {...common}>{body}</a>
      ) : (
        <button type="button" {...common} aria-expanded={picked} onClick={(ev) => onPick(e.id, ev.currentTarget, true)}>{body}</button>
      )}
    </div>
  );
}

export default function CalendarView() {
  const [genre, setGenre] = useState<string>("all");
  // Phones open on the list; the calendar renders only in the browser, so window is there.
  const [mode, setMode] = useState<Mode>(() => (window.matchMedia("(max-width: 720px)").matches ? "agenda" : "week"));
  const [picked, setPicked] = useState<Picked | null>(null);
  // The calendar opens on today (or the first premiere, if that is later).
  const [cursor, setCursor] = useState(() => new Date(Math.max(Date.parse(premieres[0].startDate), opened)));
  const [now, setNow] = useState(() => new Date());
  // Most premieres are in the evening, so the week grid opens scrolled to 16:00.
  const weekBody = useRef<HTMLDivElement>(null);
  useEffect(() => { if (weekBody.current) weekBody.current.scrollTop = (16 - DAY_START) * HOUR_PX; }, [mode]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  // Hover shows details; a click on an announced premiere pins them until Escape or a click elsewhere.
  function pick(id: string | null, el?: HTMLElement, pin = false) {
    if (!id || !el) { setPicked((cur) => (cur?.pinned ? cur : null)); return; }
    const r = el.getBoundingClientRect();
    const narrow = window.innerWidth < 720; // phones: under the premiere instead of beside it
    const flip = !narrow && r.right + 300 > window.innerWidth;
    setPicked((cur) => (pin && cur?.pinned && cur.id === id ? null : { id, x: narrow ? 16 : flip ? r.left - 8 : r.right + 8, y: narrow ? r.bottom + 8 : r.top, flip, pinned: pin || Boolean(cur?.pinned && cur.id === id) }));
  }
  useEffect(() => {
    if (!picked?.pinned) return;
    const close = (ev: Event) => {
      if (ev instanceof KeyboardEvent && ev.key !== "Escape") return;
      if (ev.type === "pointerdown" && (ev.target as HTMLElement).closest?.(".ec-pop, .ec-ev")) return;
      setPicked(null);
    };
    window.addEventListener("keydown", close);
    window.addEventListener("pointerdown", close);
    window.addEventListener("scroll", close, true);
    return () => { window.removeEventListener("keydown", close); window.removeEventListener("pointerdown", close); window.removeEventListener("scroll", close, true); };
  }, [picked?.pinned]);

  const events = useMemo<Ev[]>(
    () =>
      premieres
        .map((p) => {
          const start = new Date(p.startDate);
          return { ...p, start, end: new Date(start.getTime() + p.minutes * 60000), onSale: bookable.has(p.id) };
        })
        .sort((a, b) => +a.start - +b.start),
    [],
  );
  const shown = useMemo(() => (genre === "all" ? events : events.filter((e) => e.resourceId === genre)), [events, genre]);
  const counts = useMemo(() => Object.fromEntries(genres.map((g) => [g.id, events.filter((e) => e.resourceId === g.id).length])), [events]);

  const weekStart = mondayOf(cursor);
  const monthStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const label =
    mode === "week"
      ? `${weekStart.toLocaleDateString([], { day: "numeric", month: "short" })} – ${addDays(weekStart, 6).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" })}`
      : monthStart.toLocaleDateString([], { month: "long", year: "numeric" });

  function step(dir: -1 | 1) {
    setPicked(null);
    setCursor((c) => (mode === "week" ? addDays(c, 7 * dir) : new Date(c.getFullYear(), c.getMonth() + dir, 1)));
  }
  function jumpToNext() {
    const next = events.find((e) => e.start.getTime() > Date.now()) ?? events[0];
    setCursor(next.start);
    setPicked(null);
  }

  let view: React.ReactNode;
  if (mode === "week") {
    const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
    const hours = Array.from({ length: DAY_END - DAY_START }, (_, i) => DAY_START + i);
    const nowTop = ((now.getHours() + now.getMinutes() / 60) - DAY_START) * HOUR_PX;
    view = (
      <div className="ec-week">
        <div className="ec-week-head">
          <span />
          {days.map((d) => (
            <span key={+d} className={sameDay(d, now) ? "today" : ""}>
              {d.toLocaleDateString([], { weekday: "short" })} <b>{d.getDate()}</b>
            </span>
          ))}
        </div>
        <div className="ec-week-body" ref={weekBody}>
          <div className="ec-week-grid" style={{ height: hours.length * HOUR_PX }}>
            <div className="ec-hours">
              {hours.map((h) => <span key={h} style={{ height: HOUR_PX }}>{`${String(h).padStart(2, "0")}:00`}</span>)}
            </div>
            {days.map((d) => {
              const from = d.getTime() + DAY_START * 3_600_000;
              const to = d.getTime() + DAY_END * 3_600_000;
              const list = shown.filter((e) => +e.end > from && +e.start < to);
              const lane = lanes(list);
              return (
                <div key={+d} className="ec-day" style={{ backgroundSize: `100% ${HOUR_PX}px` }}>
                  {sameDay(d, now) && nowTop >= 0 && nowTop <= hours.length * HOUR_PX && <i className="ec-now" style={{ top: nowTop }} />}
                  {list.map((e) => {
                    const top = Math.max(0, (+e.start - from) / 3_600_000) * HOUR_PX;
                    const bottom = Math.min(+e.end, to);
                    const height = Math.max(28, ((bottom - Math.max(+e.start, from)) / 3_600_000) * HOUR_PX - 2);
                    const { col, cols } = lane.get(e.id)!;
                    return (
                      <Chip key={e.id} e={e} onPick={pick} picked={picked?.id === e.id}
                        style={{ position: "absolute", top, height, zIndex: col + 1, left: `calc(${cascade(col, cols)}% + 2px)`, width: `calc(${100 - cascade(col, cols)}% - 4px)` }} />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  } else if (mode === "month") {
    const first = mondayOf(monthStart);
    const cells = Array.from({ length: 42 }, (_, i) => addDays(first, i));
    view = (
      <div className="ec-month">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => <span key={w} className="ec-month-dow">{w}</span>)}
        {cells.map((d) => {
          const list = shown.filter((e) => sameDay(e.start, d));
          return (
            <div key={+d} className={`ec-month-cell${d.getMonth() !== monthStart.getMonth() ? " out" : ""}${sameDay(d, now) ? " today" : ""}`}>
              <b>{d.getDate()}</b>
              {list.map((e) => <Chip key={e.id} e={e} compact onPick={pick} picked={picked?.id === e.id} />)}
            </div>
          );
        })}
      </div>
    );
  } else {
    const end = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 1);
    const list = shown.filter((e) => e.start >= monthStart && e.start < end);
    const byDay = new Map<number, Ev[]>();
    list.forEach((e) => { const k = +midnight(e.start); byDay.set(k, [...(byDay.get(k) ?? []), e]); });
    view = (
      <div className="ec-agenda">
        {byDay.size === 0 && <p className="muted ec-agenda-empty">No premieres this month. <button type="button" className="ec-link" onClick={jumpToNext}>Go to the next one</button></p>}
        {[...byDay].map(([k, items]) => (
          <section key={k}>
            <h3 className={sameDay(new Date(k), now) ? "today" : ""}>{day(new Date(k))}</h3>
            {items.map((e) => <Chip key={e.id} e={e} onPick={pick} picked={picked?.id === e.id} />)}
          </section>
        ))}
      </div>
    );
  }

  return (
    <div className="ec-cal">
      <header className="ec-cal-head">
        <div>
          <p className="eyebrow">Release calendar</p>
          <h1>What&apos;s premiering</h1>
          <p className="muted">Every screening happens once, at the same moment for everyone. Times are shown in your time zone.</p>
        </div>
        <div className="ec-cal-tools">
          <button className="nav-btn" onClick={jumpToNext}>Next premiere</button>
        </div>
      </header>
      <div className="ec-chips" role="group" aria-label="Filter by genre">
        <button className={genre === "all" ? "on" : ""} onClick={() => setGenre("all")}>
          All <b>{events.length}</b>
        </button>
        {genres.map((g) => (
          <button key={g.id} className={genre === g.id ? "on" : ""} onClick={() => setGenre(g.id)} style={{ ["--dot" as string]: g.eventColor }}>
            <i />
            {g.name} <b>{counts[g.id]}</b>
          </button>
        ))}
      </div>
      <div className="ec-cal-frame">
        <div className="ec-bar">
          <div className="ec-nav">
            <button type="button" aria-label="Previous" onClick={() => step(-1)}>‹</button>
            <button type="button" className="ec-today" onClick={() => { setCursor(new Date()); setPicked(null); }}>Today</button>
            <button type="button" aria-label="Next" onClick={() => step(1)}>›</button>
            <h2 aria-live="polite">{label}</h2>
          </div>
          <div className="ec-seg" role="group" aria-label="View">
            {(["week", "month", "agenda"] as Mode[]).map((m) => (
              <button key={m} type="button" className={mode === m ? "on" : ""} aria-pressed={mode === m} onClick={() => { setMode(m); setPicked(null); }}>
                {m === "week" ? "Week" : m === "month" ? "Month" : "List"}
              </button>
            ))}
          </div>
        </div>
        {view}
      </div>
      {picked && (() => {
        const e = events.find((x) => x.id === picked.id);
        if (!e) return null;
        const top = Math.max(8, Math.min(picked.y, window.innerHeight - 280));
        return (
          <div className="ec-pop" role="tooltip" style={{ top, left: picked.flip ? undefined : picked.x, right: picked.flip ? window.innerWidth - picked.x : undefined }}>
            <Details e={e} />
          </div>
        );
      })()}
      <p className="ec-cal-legend muted">
        <span className="ec-pill sale">USD 6.99</span> on sale now, tap to book · <span className="ec-pill">Soon</span> announced, tickets open soon
      </p>
    </div>
  );
}
