# E-Cinema for iPhone, iPad and Android

One React Native (Expo) codebase builds both store apps. Every screen is e-cinema.net inside a
native shell, so accounts, tickets, rooms and parties are the same on the web and in the apps,
and a change to the site reaches the apps at once without a store update.

What the app adds on top of the site:

| | |
|---|---|
| Native tab bar | Home, Premieres, Clips, Parties, Me (Figma Android "Bottom nav" 23:105), drawn by iOS and Android themselves |
| Phone alerts | Every notification (premiere starts in 1 hour, party invites, payments...) also arrives as a phone alert. Tapping it opens the page |
| Screenshot block | Screenshots and screen recording are blocked while a film is on screen (`/room`, `/watch`, `/rewatch`) |
| Links open the app | e-cinema.net links open in the app (universal links / Android app links) |
| Passkeys | Sign in with the same passkeys as the website (`webcredentials:e-cinema.net`) |
| Offline screen | A clear "You're offline" screen that comes back by itself |
| Share | The site's share buttons open the phone's share sheet |
| Back | Android back button and iPhone swipe-back go back inside the page |

## Buying tickets in the apps

Seats, plans, pre-orders and gifts are digital goods, and Apple and Google only allow their own
billing for those inside an app (they keep 15-30%). Decided on 22 Dec 2026: people buy on the
website and watch in the app. `SELL_DIGITAL_IN_APP` in [`src/lib/site.ts`](src/lib/site.ts) is
`false`, so those pages show "Tickets aren't sold in the app". Merch in the shop is a physical product, so the shop's own
checkout works in the apps.

## Run it

```bash
cd mobile
npm ci
npx expo run:ios       # needs Xcode on a Mac
npx expo run:android   # needs Android Studio
```

## One-time setup for the stores

1. **Expo account.** Sign up at expo.dev (free), then on the Mac: `cd mobile && npx eas-cli@latest login && npx eas-cli@latest init`. Copy the project ID it prints.
2. **GitHub.** Repository settings > Secrets and variables > Actions: add the secret `EXPO_TOKEN` (expo.dev > Account settings > Access tokens) and the variable `EAS_PROJECT_ID`.
3. **Apple** (Developer Program as Online Cinema Ltd, D-U-N-S 322103368):
   - App Store Connect > Apps > New app: name "E-Cinema", bundle ID `net.ecinema.app`, SKU `ecinema-ios`.
   - Put the app's Apple ID number in `eas.json` (`ascAppId`).
   - First iOS build once from the Mac so EAS can make the certificates: `npx eas-cli@latest build -p ios --profile production` and sign in to Apple when asked.
   - Render e-cinema-web: set `APPLE_TEAM_ID` (developer.apple.com > Membership) so links and passkeys open the app.
4. **Google** (Play Console organisation account, D-U-N-S 322103368):
   - Create the app "E-Cinema", package `net.ecinema.app`.
   - Firebase console > add Android app `net.ecinema.app` > download `google-services.json`, add it on expo.dev as a file environment variable named `GOOGLE_SERVICES_JSON`, and upload the FCM V1 service account key under Credentials (phone alerts on Android need it).
   - After the first upload: Play Console > App integrity > copy the app signing SHA-256, set `ANDROID_CERT_SHA256` on Render e-cinema-web.
   - Play needs one manual upload of the first build; after that `eas submit` sends them (needs a Play service account key on expo.dev).
5. **Build.** GitHub > Actions > Mobile apps > Run workflow. `preview` gives a test copy for your own phone; `production` with "submit" sends to TestFlight and Google Play internal testing.

Store listing text, privacy answers and review notes: [`store/listing.md`](store/listing.md).
