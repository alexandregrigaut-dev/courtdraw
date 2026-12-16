# Match Chart · Meccsnapló

A mobile-first PWA for tennis parents to chart a match point by point: live score, ATP/WTA-style stats and a saved match history. It works offline and installs to the Home Screen. There is no backend, no accounts and no analytics. Every match is stored in IndexedDB on the device that recorded it.

## Develop

```bash
cd match-chart
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest: scoring engine + stats
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ (service worker active) on :4173
npm run icons      # re-render PNG icons from public/icons/icon.svg (needs Playwright)
```

## Layout

| Path | What it is |
| --- | --- |
| `src/engine/match.ts` | Pure scoring engine: `applyAction(state, action)`, `replay`, display helpers |
| `src/engine/stats.ts` | Serve/return percentages and fractions derived from raw counters |
| `src/engine/match.test.ts` | 25 Vitest tests (deuce, DF, ace, tiebreak rotation, decider, super TB, BPs, undo) |
| `src/db.ts` | Dexie schema; a match is stored as its action log and rebuilt by replay |
| `src/screens/*` | Home, Setup, Live, Detail, Help (Add to Home Screen) |
| `src/i18n.ts` | English + Hungarian strings |

How the match data works: every tap is an `Action` (`serve` / `rally` / `decider`). The live screen keeps a snapshot stack, and undo pops it. After each tap the action log is written to IndexedDB, so closing or reloading the app never loses a point.

## Deploy to Vercel

1. Push this repository to GitHub (already done if you are reading this there).
2. Go to <https://vercel.com/new>, sign in with GitHub and **Import** the `courtdraw` repository.
3. In *Configure Project*:
   - **Root Directory** → click *Edit* → choose `match-chart`. This step is required because the repo root is the CourtDraw site.
   - Framework Preset: **Vite** (auto-detected). Build command `npm run build` and output directory `dist` come from `vercel.json`.
   - No environment variables are needed.
4. Click **Deploy**. After about a minute you get a URL like `https://match-chart-xxxx.vercel.app`.
5. Optional: under *Settings → Domains*, add something like `chart.yourclub.hu` and create the CNAME record your DNS provider shows.
6. Every push to the production branch redeploys automatically. Installed apps pick up the new version the next time they are opened online.

Cloudflare Pages works the same way: root directory `match-chart`, build `npm run build`, output `dist`.

## Privacy

- Nothing leaves the device. No fonts or scripts load from third-party hosts (Nunito is bundled), and there are no trackers.
- The app asks the browser for persistent storage. On iPhone, data is safest when the app is installed to the Home Screen.
