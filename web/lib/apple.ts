import "server-only";
import { createPrivateKey, randomBytes, sign } from "node:crypto";

// Sign in with Apple (OpenID Connect, authorization code, answer posted back as a form).
// Off until the Services ID, team, key ID and the .p8 key are all set.
const clientId = process.env.APPLE_CLIENT_ID;
const teamId = process.env.APPLE_TEAM_ID;
const keyId = process.env.APPLE_KEY_ID;
// Render and GitHub secrets often keep the .p8 on one line with literal \n.
const privateKey = process.env.APPLE_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
export const appleEnabled = Boolean(clientId && teamId && keyId && privateKey);

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export function startApple(base: string) {
  const state = b64url(randomBytes(24));
  const nonce = b64url(randomBytes(16));
  const url = new URL("https://appleid.apple.com/auth/authorize");
  url.search = new URLSearchParams({
    client_id: clientId!,
    redirect_uri: `${base}/api/auth/apple/callback`,
    response_type: "code",
    // Asking for name or email makes Apple post the answer back instead of using the query string.
    response_mode: "form_post",
    scope: "name email",
    state,
    nonce,
  }).toString();
  return { url: url.toString(), cookie: `${state}.${nonce}` };
}

// Apple wants the client secret as a short-lived ES256 JWT signed with the .p8 key.
function clientSecret() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "ES256", kid: keyId }));
  const body = b64url(JSON.stringify({ iss: teamId, iat: now, exp: now + 300, aud: "https://appleid.apple.com", sub: clientId }));
  const sig = sign("sha256", Buffer.from(`${head}.${body}`), { key: createPrivateKey(privateKey!), dsaEncoding: "ieee-p1363" });
  return `${head}.${body}.${b64url(sig)}`;
}

export type AppleIdentity = { subject: string; email: string; emailVerified: boolean; name: string };

// Apple sends the person's name only on their very first sign-in, as a JSON form field.
export function nameFromUser(user: string | null) {
  try {
    const n = (JSON.parse(user ?? "{}") as { name?: { firstName?: string; lastName?: string } }).name;
    return [n?.firstName, n?.lastName].filter(Boolean).join(" ").trim();
  } catch {
    return "";
  }
}

// The ID token comes straight from Apple's token endpoint over TLS, so per OpenID Connect
// we check its claims (issuer, audience, expiry, nonce) rather than re-verifying the signature.
export async function finishApple(base: string, code: string, nonce: string, name: string): Promise<AppleIdentity> {
  const res = await fetch("https://appleid.apple.com/auth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId!,
      client_secret: clientSecret(),
      code,
      grant_type: "authorization_code",
      redirect_uri: `${base}/api/auth/apple/callback`,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`apple token ${res.status}`);
  const { id_token } = (await res.json()) as { id_token?: string };
  if (!id_token) throw new Error("apple sent no id token");
  const claims = JSON.parse(Buffer.from(id_token.split(".")[1], "base64url").toString("utf8"));
  if (claims.iss !== "https://appleid.apple.com" || claims.aud !== clientId || claims.exp * 1000 < Date.now() || claims.nonce !== nonce) {
    throw new Error("apple id token failed checks");
  }
  // Apple has sent email_verified both as a boolean and as the string "true".
  const verified = claims.email_verified === true || claims.email_verified === "true";
  return { subject: String(claims.sub), email: String(claims.email ?? ""), emailVerified: verified, name };
}
