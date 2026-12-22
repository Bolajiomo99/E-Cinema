import type { NextRequest } from "next/server";
import { accountApi } from "@/lib/auth";
import { session } from "@/lib/licensing";
import { json, sameOrigin } from "@/lib/room-gate";

// POST: the CEO starts their own studio, verified at once (the API checks the CEO role).
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json(403, { error: "forbidden" });
  const s = await session();
  if (!s) return json(401, { error: "Sign in first" });
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const str = (k: string, n: number) => String(b?.[k] ?? "").trim().slice(0, n);
  const r = await accountApi("POST", "/v1/me/exec/studio", {
    name: str("name", 80), legalName: str("legalName", 120), country: str("country", 2), city: str("city", 60), website: str("website", 200),
    rights: str("rights", 2000), terms: b?.terms === true,
  }, s);
  if (r.status === 400) return json(400, { error: "Give the studio a name and country, write at least 20 characters about your rights, and accept the terms" });
  return json(r.status, r.body ?? {});
}
