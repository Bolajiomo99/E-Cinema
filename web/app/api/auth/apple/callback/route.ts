import { NextResponse, type NextRequest } from "next/server";
import { accountApi, deviceLabel, SESSION_COOKIE } from "@/lib/auth";
import { appleEnabled, finishApple, nameFromUser } from "@/lib/apple";
import { siteUrl } from "@/lib/google";

export const dynamic = "force-dynamic";

type Session = { token: string; expiresAt: string; signedOut: number };

// Apple posts the answer here as a form (response_mode=form_post). 303 turns it back into a GET.
export async function POST(req: NextRequest) {
  const base = siteUrl(req.nextUrl.origin);
  const go = (path: string) => {
    const res = NextResponse.redirect(`${base}${path}`, 303);
    res.cookies.set("a_oauth", "", { httpOnly: true, secure: true, sameSite: "none", path: "/api/auth/apple", maxAge: 0 });
    return res;
  };
  const back = (error: string) => go(`/signin?error=${error}`);
  if (!appleEnabled) return back("apple-off");
  const form = await req.formData().catch(() => null);
  const field = (k: string) => {
    const v = form?.get(k);
    return typeof v === "string" ? v : null;
  };
  // The person pressed Cancel on Apple's page: no error, just back to sign-in.
  if (field("error") === "user_cancelled_authorize") return go("/signin");
  const [state, nonce] = (req.cookies.get("a_oauth")?.value ?? "").split(".");
  const code = field("code");
  if (!state || !nonce || !code || field("state") !== state) return back("apple-failed");
  try {
    const id = await finishApple(base, code, nonce, nameFromUser(field("user")));
    const r = await accountApi("POST", "/v1/sessions/external", { provider: "apple", ...id, device: await deviceLabel() });
    if (r.status !== 200) return back(r.status === 400 ? "apple-email" : "apple-failed");
    const { session, created } = r.body as { session: Session; created: boolean };
    const res = go(created ? "/join" : session.signedOut ? "/settings/security?signedOut=1" : "/home");
    res.cookies.set(SESSION_COOKIE, session.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: new Date(session.expiresAt),
    });
    return res;
  } catch (e) {
    console.error("apple sign-in failed", (e as Error).message);
    return back("apple-failed");
  }
}
