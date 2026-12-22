import { NextResponse } from "next/server";

// Files that let e-cinema.net links open in the iPhone and Android apps, and let the apps use
// the site's passkeys and saved passwords. Served at /.well-known/apple-app-site-association
// and /.well-known/assetlinks.json (see next.config.ts).
//   APPLE_TEAM_ID          10-character Team ID from developer.apple.com > Membership
//   ANDROID_CERT_SHA256    app signing key SHA-256 from Play Console > App integrity (comma-separated)
const BUNDLE_ID = "net.ecinema.app";

export function GET(req: Request) {
  const which = new URL(req.url).searchParams.get("file");
  const headers = { "Content-Type": "application/json", "Cache-Control": "public, max-age=3600" };
  if (which === "apple") {
    const team = process.env.APPLE_TEAM_ID?.trim();
    if (!team || !/^[A-Z0-9]{10}$/.test(team)) return new NextResponse("not set up", { status: 404 });
    const app = `${team}.${BUNDLE_ID}`;
    return NextResponse.json(
      {
        applinks: {
          details: [{ appIDs: [app], components: [{ "/": "/api/*", exclude: true }, { "/": "/studio/*", exclude: true }, { "/": "/executive/*", exclude: true }, { "/": "/*" }] }],
        },
        webcredentials: { apps: [app] },
      },
      { headers },
    );
  }
  if (which === "android") {
    const prints = (process.env.ANDROID_CERT_SHA256 ?? "").split(",").map((s) => s.trim().toUpperCase()).filter((s) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s));
    if (!prints.length) return new NextResponse("not set up", { status: 404 });
    return NextResponse.json(
      [
        {
          relation: ["delegate_permission/common.handle_all_urls", "delegate_permission/common.get_login_creds"],
          target: { namespace: "android_app", package_name: BUNDLE_ID, sha256_cert_fingerprints: prints },
        },
      ],
      { headers },
    );
  }
  return new NextResponse("not found", { status: 404 });
}
