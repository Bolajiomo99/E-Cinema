// Checks the Google and Apple sign-in keys without signing anyone in: each token endpoint gets a
// made-up code. "invalid_grant" means the client and its secret were accepted (only the code was
// wrong); "invalid_client" means the keys themselves are wrong. Prints statuses, never a secret.
import { createPrivateKey, sign } from "node:crypto";

const b64url = (b) => Buffer.from(b).toString("base64url");
let failed = false;

async function tryToken(name, url, body) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body) });
  const { error } = await res.json().catch(() => ({}));
  const ok = error === "invalid_grant";
  console.log(`${name}: ${ok ? "keys accepted" : `rejected (${error ?? res.status})`}`);
  if (!ok) failed = true;
}

const g = { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET };
if (g.id && g.secret) {
  await tryToken("google", "https://oauth2.googleapis.com/token", {
    code: "check-only", client_id: g.id, client_secret: g.secret, redirect_uri: "https://e-cinema.net/api/auth/google/callback", grant_type: "authorization_code",
  });
} else console.log("google: not set");

const a = { id: process.env.APPLE_CLIENT_ID, team: process.env.APPLE_TEAM_ID, kid: process.env.APPLE_KEY_ID, key: process.env.APPLE_PRIVATE_KEY?.replace(/\\n/g, "\n").trim() };
if (a.id && a.team && a.kid && a.key) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: "ES256", kid: a.kid }));
  const body = b64url(JSON.stringify({ iss: a.team, iat: now, exp: now + 300, aud: "https://appleid.apple.com", sub: a.id }));
  let secret;
  try {
    secret = `${head}.${body}.${b64url(sign("sha256", Buffer.from(`${head}.${body}`), { key: createPrivateKey(a.key), dsaEncoding: "ieee-p1363" }))}`;
  } catch (e) {
    console.log(`apple: the .p8 key could not be read (${e.code ?? "bad key"})`);
    failed = true;
  }
  if (secret) {
    await tryToken("apple", "https://appleid.apple.com/auth/token", {
      client_id: a.id, client_secret: secret, code: "check-only", grant_type: "authorization_code", redirect_uri: "https://e-cinema.net/api/auth/apple/callback",
    });
  }
} else console.log(`apple: not set (${["APPLE_CLIENT_ID", "APPLE_TEAM_ID", "APPLE_KEY_ID", "APPLE_PRIVATE_KEY"].filter((n) => !process.env[n]).join(", ")} missing)`);

process.exit(failed ? 1 : 0);
