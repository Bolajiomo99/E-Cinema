import { NextResponse } from "next/server";
import { findShowtime } from "@/lib/catalog";
import { studioMedia } from "@/lib/live-catalog";
import { FILM_ID, mediaEnabled, studioVideoLink } from "@/lib/media";
import { recordView } from "@/lib/views";

export const dynamic = "force-dynamic";

const CLIP_ID = /^[0-9a-f-]{36}$/;

// GET /api/clips/<showtime id>/<clip id>: a short-lived signed link to one of the 30s or 60s
// 9:16 clips the studio uploaded for the home Clips row.
export async function GET(req: Request, { params }: { params: Promise<{ film: string; clip: string }> }) {
  const { film, clip } = await params;
  if (!FILM_ID.test(film) || !CLIP_ID.test(clip) || !findShowtime(film)) return NextResponse.json({ error: "Unknown clip" }, { status: 404 });
  if (!mediaEnabled) return NextResponse.json({ error: "Clips are not switched on here" }, { status: 503 });
  const key = studioMedia(film)?.clips.get(clip);
  if (!key) return NextResponse.json({ error: "Unknown clip" }, { status: 404 });
  try {
    const url = await studioVideoLink(key);
    if (!url) return NextResponse.json({ error: "Unknown clip" }, { status: 404 });
    await recordView(req, film, "clip");
    return NextResponse.json({ url, studio: true }, { headers: { "Cache-Control": "private, max-age=300" } });
  } catch {
    return NextResponse.json({ error: "Clip unavailable" }, { status: 502 });
  }
}
