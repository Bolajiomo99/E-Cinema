"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { CeoStudio } from "@/lib/exec";

// The CEO's own studio, on Content and studios. Starting it here verifies it at once (the CEO is
// the one who verifies studios), with rights declared and terms accepted in the same step. After
// that the CEO is its owner and does everything a studio does from the studio portal.
const PORTAL: [string, string, string][] = [
  ["Upload a film", "/studio/upload", "Master, stems, subtitles, trailer and 30s/60s clips"],
  ["Films", "/studio/films", "Details, poster, trailer and clips of each film"],
  ["Premieres and pricing", "/studio/premieres", "Date, seats and price in every country"],
  ["AI dubbing", "/studio/dubs", "Dub tracks in other languages"],
  ["Control room", "/studio/control", "Live screenings, announcements, moderation"],
  ["Analytics", "/studio/analytics", "Tickets, countries and the funnel"],
  ["Marketing", "/studio/marketing", "Campaign links and AI clip moments"],
  ["Payouts", "/studio/payouts", "The studio's 70% after each screening"],
  ["Team", "/studio/team", "Add people to the studio"],
  ["Settings", "/studio/settings", "Payout details, territories, webhooks"],
];

export default function ExecOwnStudio({ studio, countries }: { studio: CeoStudio | null; countries: [string, string][] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [f, setF] = useState({ name: "", legalName: "Online Cinema Ltd", country: "NG", city: "Lagos", website: "https://e-cinema.net", rights: "", terms: false });

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch("/api/executive/studio", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(f) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) { setOpen(false); router.refresh(); }
    else setErr(j.error || "That did not go through. Try again.");
  }

  if (studio && studio.status === "verified") {
    return (
      <section className="exc exn exn-own">
        <div className="exc-card">
          <div className="exc-card-h">
            <h2>Your studio · {studio.name}</h2>
            <Link className="exa-red" href="/studio">Open the studio portal</Link>
          </div>
          <p className="exm-note">You own this studio. Everything a studio can do is one click away; your films show on the site like any studio&apos;s.</p>
          <div className="exn-own-grid">
            {PORTAL.map(([t, href, sub]) => (
              <Link key={href} href={href} className="exn-own-link"><b>{t}</b><small>{sub}</small></Link>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="exc exn exn-own">
      <div className="exc-card">
        <div className="exc-card-h">
          <h2>Your own studio</h2>
          <button className="exa-red" onClick={() => { setErr(""); setOpen(true); }}>{studio ? `Verify ${studio.name}` : "Start your studio"}</button>
        </div>
        <p className="exm-note">
          {studio ? `You already started ${studio.name} in the studio portal. Finish it here and it is verified at once.` : "Start a studio you own to upload your own films, trailers and clips, publish premieres and get paid like any studio. It is verified at once because you verify studios."}
        </p>
      </div>
      {open && (
        <div className="exa-scrim" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <form className="exa-dialog exa" role="dialog" aria-modal="true" aria-labelledby="exn-own-t" onSubmit={start}>
            <div className="exa-dh"><h2 id="exn-own-t">{studio ? `Verify ${studio.name}` : "Start your studio"}</h2></div>
            {!studio && (
              <div className="exa-grid">
                <label>Studio name<input required minLength={2} maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="The name viewers see" /></label>
                <label>Legal name<input maxLength={120} value={f.legalName} onChange={(e) => setF({ ...f, legalName: e.target.value })} /></label>
                <label>Country<select value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })}>{countries.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label>
                <label>City<input maxLength={60} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></label>
              </div>
            )}
            <label className="exa-full">Your rights to the films<textarea className="exn-note" required minLength={20} maxLength={2000} value={f.rights} onChange={(e) => setF({ ...f, rights: e.target.value })} placeholder="For example: Online Cinema Ltd owns or holds the licence for every film, trailer and clip this studio uploads, in every country it sells in." /></label>
            <label className="exn-check"><input type="checkbox" checked={f.terms} onChange={(e) => setF({ ...f, terms: e.target.checked })} /> I accept the <Link href="/legal/studios" target="_blank">studio terms</Link></label>
            {err && <p className="exa-msg bad" role="alert">{err}</p>}
            <div className="exa-dact">
              <button type="button" className="exa-ghost" onClick={() => setOpen(false)}>Cancel</button>
              <button className="exa-red" disabled={busy || !f.terms || f.rights.trim().length < 20 || (!studio && f.name.trim().length < 2)}>{busy ? "Starting…" : studio ? "Verify studio" : "Start studio"}</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
