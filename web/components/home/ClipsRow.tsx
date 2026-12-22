import TrailerButton from "@/components/landing/TrailerButton";
import type { Showtime } from "@/lib/catalog";

type Item = { s: Showtime; clip?: string; seconds?: number };

const length = (sec?: number) => (sec ? (sec <= 35 ? "30s clip" : sec <= 65 ? "60s clip" : "clip") : "clip");

// "Clips" row from Figma Home (17:295): tall 9:16 cards. The 30s and 60s clips studios upload
// in their portal come first, newest film first; the rest of the row plays each premiere's trailer.
export default function ClipsRow({ films }: { films: Showtime[] }) {
  const clips: Item[] = films.flatMap((s) => (s.clips ?? []).map((c) => ({ s, clip: c.id, seconds: c.seconds })));
  const withClips = new Set(clips.map((c) => c.s.id));
  const items: Item[] = [...clips, ...films.filter((s) => !withClips.has(s.id)).map((s) => ({ s }))].slice(0, 6);
  return (
    <section className="lp-section hm-row" aria-labelledby="hm-clips">
      <div className="hm-row-head">
        <div><h2 id="hm-clips">Clips</h2><p>Short clips and trailers from this week&apos;s premieres, straight from the studios.</p></div>
      </div>
      <div className="hm-clips">
        {items.map(({ s, clip, seconds }) => {
          const c = s.poster ?? { from: "#1b1b21", via: "#0e0e12", to: "#000", glow: "rgba(227,24,45,.45)" };
          return (
            <TrailerButton key={clip ?? s.id} film={s.id} clip={clip} title={s.film} className="hm-clip">
              <span className="hm-clip-bg" style={{ background: `linear-gradient(180deg, ${c.from} 0%, ${c.via} 60%, ${c.to} 100%)` }} />
              {s.posterImage && <span className="hm-clip-bg hm-clip-img" style={{ backgroundImage: `url(${s.posterImage})` }} />}
              <span className="hm-clip-glow" style={{ background: `radial-gradient(circle, ${c.glow}, transparent 70%)` }} />
              <span className="hm-clip-shade" />
              <span className="hm-clip-play" aria-hidden><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z" /></svg></span>
              <span className="hm-clip-c"><strong>{s.film} · {clip ? length(seconds) : "trailer"}</strong><small>{s.studio}</small></span>
            </TrailerButton>
          );
        })}
      </div>
    </section>
  );
}
