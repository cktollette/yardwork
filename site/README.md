# Klippa site

Static tester-recruitment funnel, privacy policy (`privacy.html`), and its
plain-language summary (`trust.html`, "Your data"), and a support page
(`support.html`, the App Store listing's support URL), and use-case pages
(`pre-emergent-north-texas.html`; its zone dates must match `src/reminder/window.ts`) for getklippa.com.
Search: `robots.txt` and `sitemap.xml` sit beside the pages; every page has a canonical link
without `.html` (Cloudflare Pages serves `/support.html` at `/support`). Add each new page to
the sitemap. Kent's Search Console tag, once added, is never removed. The
summary reuses the policy's wording: change both in the same PR. The
landing page's primary call to action is the TestFlight join link for the
beta. Deploys via Cloudflare Pages from the `site/` directory.
Production branch: `main`.

## Assets

Referenced by the pages, kept alongside them in `site/`:

- `wordmark-white.svg` - the wordmark in white for the green hero (same paths as
  `wordmark-gradient.svg`, fills set to white). The hero shows `shot-1.png` and `shot-2.png` as
  overlapping phones, like `og.png`.
- `favicon.png` — square app icon (favicon + apple-touch-icon), 1024×1024.
- `og.png` - Open Graph / Twitter social share card (1200x630): the white
  wordmark on primary green with two phone screens.
- `shot-1.png` (Statistics), `shot-2.png` (Mow detail), `shot-3.png` (Log),
  `shot-4.png` (Lawn) - iPhone screenshots (portrait, 1206x2622). Displayed
  in order: shot-4, shot-1, shot-2, shot-3. Source: the `smoke-screenshots`
  branch (CI simulator captures with demo data); the dev client's gear button
  is painted out of the site copies.
