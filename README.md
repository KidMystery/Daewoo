# Dayfund

A calendar-first personal budget that imports directly from the Google Sheet, so you
never re-key the data. Installable as a PWA (Android home screen), works offline.

## Running it

```bash
npm install
npm run dev        # http://localhost:5173
npm run typecheck  # tsc --noEmit
npm test           # vitest
npm run build      # dist/
```

## Importing from Google Sheets

Share the sheet as **Anyone with the link can view**, then paste the link into
Import (top bar → "Sheet", or Settings → Google Sheets import). Optionally give a
tab name such as `Month1`; leaving it blank uses the first tab.

Re-importing a month **replaces** that month and leaves the others alone.

### How the sheet is read

The sheet is a visual layout, not a table, so parsing is geometric
(`src/lib/sheets.ts`):

| What | Where |
|---|---|
| Month + year | first row containing a month name and a 4-digit year |
| Opening / closing balance | the number to the right of the `opening balance` / `closing balance` label |
| Daily running balance | cells shaped `12          1526.51` |
| Item label | column `C-1`, where `C` is a column holding a bare day number |
| Item amount | column `C+1` |

**Daily balances are treated as the source of truth.** Labelled items are matched
against each day's balance delta; if they don't account for it, the remainder is
added as a single `Unlabelled spending` / `Unlabelled income` entry, tagged in the
UI. An imported month therefore always reconciles to the sheet's closing balance.

For January 2024 that means opening 1200 → closing **1779.51**, with the seven
labelled items (Car Insurance, Rent Insurance, Bus, Train, Paycheck, Groceries,
Train) recovered by name and the remaining movements marked unlabelled.

### Why a proxy

Google's CSV endpoints send no `Access-Control-Allow-Origin`, so the browser cannot
fetch them directly. Both environments expose the same `/api/sheet` path:

- **dev** — `vite-plugins/sheet-proxy.ts`
- **production** — `functions/api/sheet.js` (Cloudflare Pages Function)

Client code is identical in both. On a host without functions (plain static
hosting), the Paste-CSV path in the import dialog still works.

## Deploying

Cloudflare Pages picks up `functions/` automatically:

```bash
npm run build
npx wrangler pages deploy dist
```

On Vercel, move `functions/api/sheet.js` to `api/sheet.js` and export a default
handler instead.

## Android

It is a PWA — `manifest.webmanifest` plus `public/sw.js`. Visit the deployed URL in
Chrome and choose **Install app**. For a Play Store listing later, wrap the same URL
with [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap) (TWA); no rewrite
needed.

## Layout

- **Calendar** is the default screen and the focus on mobile: full-bleed grid,
  each cell showing the day's net change and running balance.
- **Swipe left/right** anywhere on the page moves between months. Vertical drags are
  ignored so the page still scrolls.
- The spreadsheet's left-hand column (opening balance, totals, entry) is the
  **entry rail**: a sidebar beside the calendar on desktop, and its own **Entry**
  screen on mobile so it never crowds the calendar.

## Data

Everything is local (`localStorage`): transactions, per-month opening balances, and
the last viewed month. There is no account and nothing is uploaded. Settings →
Clear local data wipes it.
