import { cookies } from "next/headers";
import { accountApi, SESSION_COOKIE } from "@/lib/auth";
import { json, sameOrigin } from "@/lib/room-gate";

// The iPhone and Android apps call this from inside their web view after sign-in, so the
// viewer's notifications also arrive as phone alerts. DELETE on sign-out.
const TOKEN = /^ExponentPushToken\[[A-Za-z0-9_-]{10,64}\]$/;

async function forward(method: "POST" | "DELETE", req: Request) {
  if (!sameOrigin(req)) return json(403, { error: "forbidden" });
  const s = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!s) return json(401, { error: "Sign in first" });
  const b = (await req.json().catch(() => null)) as { token?: unknown; platform?: unknown } | null;
  const token = typeof b?.token === "string" ? b.token : "";
  const platform = typeof b?.platform === "string" ? b.platform : "";
  if (!TOKEN.test(token) || (method === "POST" && platform !== "ios" && platform !== "android")) return json(400, { error: "bad push token" });
  const r = await accountApi(method, "/v1/me/push-devices", method === "POST" ? { token, platform } : { token }, s);
  return json(r.status, r.body ?? {});
}

export const POST = (req: Request) => forward("POST", req);
export const DELETE = (req: Request) => forward("DELETE", req);
