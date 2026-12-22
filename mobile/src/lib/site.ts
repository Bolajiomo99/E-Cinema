// The app shows e-cinema.net inside native screens, so every page, account and ticket is the
// same on the web, iPhone and Android.
export const SITE = 'https://e-cinema.net';
export const HOSTS = new Set(['e-cinema.net', 'www.e-cinema.net']);

// Payment pages that stay on our site inside the web view (merch is a physical product, so the
// store's own checkout is allowed in the apps).
export const PAY_HOSTS = [/(^|\.)paypal\.com$/, /(^|\.)paystack\.(co|com)$/, /(^|\.)flutterwave\.com$/, /(^|\.)sumsub\.com$/];

// Seats, plans, pre-orders and gifts are digital, so Apple and Google only allow their own
// billing for them inside an app. Until that is decided the apps don't sell them: these pages
// open the "Buy on the website" screen instead. Set to true once in-app billing is wired.
export const SELL_DIGITAL_IN_APP = false;
export const DIGITAL_PURCHASE = /^\/(checkout|plans|plan\/|gift(\/|$)|preorder\/|unlock\/)/;

// Pages where the film is on screen: screenshots and screen recording are blocked there.
export const PROTECTED = /^\/(room|watch|rewatch|classics\/watch)(\/|$)/;

// Each tab's start page. A link to one of these switches tab instead of loading inside another.
export const TABS = {
  index: '/home',
  premieres: '/releases',
  clips: '/home#hm-clips',
  parties: '/parties',
  me: '/u/me',
} as const;
export type TabName = keyof typeof TABS;

export function sitePath(url: string): string | null {
  try {
    const u = new URL(url);
    return HOSTS.has(u.hostname) ? u.pathname + u.search + u.hash : null;
  } catch {
    return null;
  }
}
