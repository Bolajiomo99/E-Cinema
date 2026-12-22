import { NextResponse, type NextRequest } from "next/server";
import { appleEnabled, startApple } from "@/lib/apple";
import { siteUrl } from "@/lib/google";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const base = siteUrl(req.nextUrl.origin);
  if (!appleEnabled) return NextResponse.redirect(`${base}/signin?error=apple-off`);
  const { url, cookie } = startApple(base);
  const res = NextResponse.redirect(url);
  // Apple posts the answer back from appleid.apple.com, a cross-site POST,
  // so this short-lived cookie has to be SameSite=None to come back with it.
  res.cookies.set("a_oauth", cookie, {
    httpOnly: true,
    secure: true,
    sameSite: "none",
    path: "/api/auth/apple",
    maxAge: 600,
  });
  return res;
}
