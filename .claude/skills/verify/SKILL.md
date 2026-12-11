---
name: verify
description: Build/launch/drive recipe for verifying sanguine-web UI changes at runtime
---

# Verifying sanguine-web changes

## Launch

```bash
npm run dev    # react-router dev (Vite HMR) — serves on http://localhost:5173 (NOT 3000)
npm run dev:mock -- --port 5199 --strictPort   # fixtures, no DB/WOM; any free port
```

First page load compiles on demand and hits live external APIs (WOM, OSRS
wiki prices) — allow 30-120s timeouts on first request per route. The first
visit to a route can also make Vite discover and re-optimize deps and reload the
page; React then reports "Invalid hook call" from chunks with two different
`?v=` hashes. That is the optimizer, not the app: load the route again.

In Git Bash, set `MSYS_NO_PATHCONV=1` before passing `/route` arguments to a
Node script, or they arrive as `C:/Program Files/Git/route`.

## Finding real data to drive

- Loader data is turbo-stream encoded (single fetch), not JSON: ids appear as
  bare values, not `"id":123` pairs. Fetch a route's data directly with
  `curl <base>/<route>.data` (e.g. `/users.data`) and grep values from that, or
  take ids from `app/mocks` fixtures under dev:mock (event `168864`).
- Event ids aren't in hrefs (rows navigate via onClick).
  Known-good event with drops: `144882`. Some ids 500 (bad/foreign comps).
- Participant discordIds with drops: grep 17-19 digit quoted values from
  `/events/<id>.data`.
- The participant breakdown dialog deep-links: `/events/<id>?participant=<key>`
  (key is a discordId, or `discordId:AltName` URL-encoded for alts).

## Client-side navigation

To exercise every route's single-fetch data request from one document, load
`/`, then `Runtime.evaluate` `window.__reactRouterDataRouter.navigate(path)` per
path and read `__reactRouterDataRouter.state.errors` (null when clean) plus a
window marker set before navigating (still present means no full reload).

## Screenshots

- Desktop: headless Chrome works:
  `& "C:\Program Files\Google\Chrome\Application\chrome.exe" --headless=new
  --disable-gpu --force-device-scale-factor=1 --window-size=1280,900
  --virtual-time-budget=15000 --screenshot=out.png <url>`
- **Mobile: do NOT trust `--window-size=390,...`** — Windows DPI scaling clips
  content and fakes horizontal overflow. Use real CDP emulation
  (`Emulation.setDeviceMetricsOverride` width 390) — launch Chrome with
  `--remote-debugging-port` + `--user-data-dir=<scratch>` and drive it with a
  Node script using the built-in WebSocket (Node 22+; no deps needed):
  fetch `/json` for the ws URL, send `Page.enable` → override → `Page.navigate`
  → wait `Page.loadEventFired` + ~4s hydration → `Page.captureScreenshot`.
  Also evaluate `document.documentElement.scrollWidth` to check overflow
  numerically instead of eyeballing.
- Recharts entrance animations may not have painted at screenshot time — an
  "empty" chart with axes drawn is usually the animation, not missing data.
  Interactive elements can be clicked via `Runtime.evaluate` (`el.click()`).
